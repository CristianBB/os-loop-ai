import type {
  UUIDv7,
  IsoDateString,
  SkillPackage,
  SkillDraft,
  SkillManifest,
  MarketplaceSearchResult,
  MarketplaceCompatibilityReport,
  MarketplaceTrustReport,
  MarketplaceInstallPlan,
  MarketplaceInstallApproval,
  CompatibilityStatus,
  InstalledSkillRecord,
  SkillUpdateRecord,
} from '@/types';
import type {
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  SkillPackageRepository,
  SkillDraftRepository,
} from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { checkSkillCompatibility } from '@/lib/skills/skill-compatibility-service';
import { exportSkill } from '@/lib/skills/skill-import-export-service';
import type {
  MarketplaceRemoteAdapter,
  MarketplaceSearchFilters,
  MarketplaceSkillDetails,
} from './marketplace-remote-adapter';

export interface MarketplaceServiceDeps {
  remoteAdapter: MarketplaceRemoteAdapter;
  installedSkillRepo: InstalledSkillRepository;
  updateRecordRepo: SkillUpdateRecordRepository;
  cachedMetaRepo: MarketplaceCachedMetaRepository;
  packageRepo: SkillPackageRepository;
  draftRepo: SkillDraftRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export async function search(
  deps: MarketplaceServiceDeps,
  query: string,
  filters: MarketplaceSearchFilters | null,
  page: number,
  pageSize: number,
): Promise<MarketplaceSearchResult> {
  try {
    const result = await deps.remoteAdapter.search(query, filters, page, pageSize);

    for (const ref of result.results) {
      await deps.cachedMetaRepo.put(ref);
    }

    return result;
  } catch {
    return {
      query,
      results: [],
      totalCount: 0,
      page,
      pageSize,
    };
  }
}

export async function getSkillDetails(
  deps: MarketplaceServiceDeps,
  marketplaceId: string,
): Promise<MarketplaceSkillDetails> {
  return deps.remoteAdapter.getSkillDetails(marketplaceId);
}

export function evaluateCompatibility(
  deps: MarketplaceServiceDeps,
  manifest: SkillManifest,
  requiredTools: string[],
): MarketplaceCompatibilityReport {
  const localCheck = checkSkillCompatibility(
    { toolRegistry: deps.toolRegistry },
    manifest,
    requiredTools,
  );

  const blockers: string[] = [];
  const warnings: string[] = [];

  for (const issue of localCheck.issues) {
    if (issue.includes('not available')) {
      blockers.push(issue);
    } else {
      warnings.push(issue);
    }
  }

  let status: CompatibilityStatus;
  if (blockers.length > 0) {
    status = 'incompatible';
  } else if (warnings.length > 0) {
    status = 'partially_compatible';
  } else {
    status = 'compatible';
  }

  return {
    skillId: '',
    status,
    warnings,
    blockers,
  };
}

export function evaluateTrust(
  details: MarketplaceSkillDetails,
): MarketplaceTrustReport {
  return details.trust;
}

export async function createInstallPlan(
  deps: MarketplaceServiceDeps,
  marketplaceId: string,
): Promise<MarketplaceInstallPlan> {
  const details = await deps.remoteAdapter.getSkillDetails(marketplaceId);
  const exportPkg = await deps.remoteAdapter.fetchSkillPackage(
    marketplaceId,
    details.latestVersion,
  );

  const compatibilityReport = evaluateCompatibility(
    deps,
    details.manifest,
    exportPkg.requiredTools,
  );
  const trustReport = evaluateTrust(details);

  const requiredPermissions = details.manifest.permissions.map(
    (permission) => `${permission.type}:${permission.scope}`,
  );

  return {
    skillRef: details.ref,
    compatibilityReport: {
      ...compatibilityReport,
      skillId: details.ref.marketplaceId,
    },
    trustReport,
    requiredBindings: details.requiredBindings,
    requiredPermissions,
    requiresConfiguration: exportPkg.configSchema !== null,
    estimatedSize: null,
  };
}

export function approveInstallPlan(
  plan: MarketplaceInstallPlan,
): MarketplaceInstallApproval {
  return {
    approved: true,
    acknowledgedPermissions: [...plan.requiredPermissions],
    acknowledgedBindings: [...plan.requiredBindings],
    configurationAccepted: true,
  };
}

function validateInstallApproval(
  plan: MarketplaceInstallPlan,
  approval: MarketplaceInstallApproval,
): void {
  if (!approval.approved) {
    throw new Error('Install approval rejected');
  }

  const missingPermissions = plan.requiredPermissions.filter(
    (permission) => !approval.acknowledgedPermissions.includes(permission),
  );
  if (missingPermissions.length > 0) {
    throw new Error(
      `Install approval missing required permissions: ${missingPermissions.join(', ')}`,
    );
  }

  const missingBindings = plan.requiredBindings.filter(
    (binding) => !approval.acknowledgedBindings.includes(binding),
  );
  if (missingBindings.length > 0) {
    throw new Error(
      `Install approval missing required bindings: ${missingBindings.join(', ')}`,
    );
  }

  if (plan.requiresConfiguration && !approval.configurationAccepted) {
    throw new Error('Install approval missing configuration acceptance');
  }
}

export async function installSkill(
  deps: MarketplaceServiceDeps,
  marketplaceId: string,
  approval: MarketplaceInstallApproval,
): Promise<{ skillId: UUIDv7; version: string }> {
  const existing = await deps.installedSkillRepo.getByMarketplaceId(marketplaceId);
  if (existing) {
    throw new Error(`Skill with marketplace ID "${marketplaceId}" is already installed`);
  }

  const plan = await createInstallPlan(deps, marketplaceId);
  validateInstallApproval(plan, approval);
  const details = await deps.remoteAdapter.getSkillDetails(marketplaceId);
  const exportPkg = await deps.remoteAdapter.fetchSkillPackage(
    marketplaceId,
    details.latestVersion,
  );

  const compatReport = plan.compatibilityReport;
  if (compatReport.status === 'incompatible') {
    throw new Error(
      `Skill is incompatible: ${compatReport.blockers.join('; ')}`,
    );
  }

  const now = deps.tsGen();
  const skillId = deps.idGen();

  const pkg: SkillPackage = {
    id: skillId,
    name: exportPkg.name,
    description: exportPkg.description,
    version: exportPkg.version,
    sourceType: 'marketplace',
    lifecycleState: 'installed',
    marketplaceId,
    author: exportPkg.author,
    authorship: { origin: 'user' },
    manifest: exportPkg.manifest,
    steps: exportPkg.steps,
    config: null,
    configSchema: exportPkg.configSchema,
    runtimeDependencies: exportPkg.runtimeDependencies,
    requiredTools: exportPkg.requiredTools,
    docs: exportPkg.docs,
    trustMetadata: {
      verified: plan.trustReport.verified,
      installCount: plan.trustReport.installCount,
      rating: plan.trustReport.rating,
      ratingCount: plan.trustReport.ratingCount,
      lastAuditedAt: plan.trustReport.lastAuditedAt,
      securityStatus: plan.trustReport.securityStatus,
    },
    installedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(pkg);
  deps.skillRegistry.register(pkg);

  const record: InstalledSkillRecord = {
    skillId,
    marketplaceId,
    installedVersion: exportPkg.version,
    latestVersion: details.latestVersion,
    installedAt: now,
    lastCheckedAt: now,
  };

  await deps.installedSkillRepo.put(record);

  return { skillId, version: exportPkg.version };
}

export async function updateSkill(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<SkillUpdateRecord> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg || pkg.sourceType !== 'marketplace' || !pkg.marketplaceId) {
    throw new Error(`Marketplace skill not found: ${skillId}`);
  }

  const latestVersion = await deps.remoteAdapter.getLatestVersion(pkg.marketplaceId);
  const exportPkg = await deps.remoteAdapter.fetchSkillPackage(
    pkg.marketplaceId,
    latestVersion,
  );

  const fromVersion = pkg.version;

  deps.skillRegistry.unregister(skillId);

  const updatedPkg: SkillPackage = {
    ...pkg,
    version: exportPkg.version,
    steps: exportPkg.steps,
    manifest: exportPkg.manifest,
    runtimeDependencies: exportPkg.runtimeDependencies,
    requiredTools: exportPkg.requiredTools,
    docs: exportPkg.docs,
    lifecycleState: 'installed',
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updatedPkg);
  deps.skillRegistry.register(updatedPkg);

  const installedRecord = await deps.installedSkillRepo.get(skillId);
  if (installedRecord) {
    await deps.installedSkillRepo.put({
      ...installedRecord,
      installedVersion: exportPkg.version,
      latestVersion: exportPkg.version,
      lastCheckedAt: deps.tsGen(),
    });
  }

  const updateRecord: SkillUpdateRecord = {
    id: deps.idGen(),
    skillId,
    fromVersion,
    toVersion: exportPkg.version,
    changesDescription: `Updated from ${fromVersion} to ${exportPkg.version}`,
    updatedAt: deps.tsGen(),
  };

  await deps.updateRecordRepo.put(updateRecord);

  return updateRecord;
}

export async function disableMarketplaceSkill(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<SkillPackage> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  const updated: SkillPackage = {
    ...pkg,
    lifecycleState: 'disabled',
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updated);
  deps.skillRegistry.unregister(skillId);

  return updated;
}

export async function forkSkill(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<SkillDraft> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  const now = deps.tsGen();

  const draft: SkillDraft = {
    id: deps.idGen(),
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    sourceType: 'local',
    author: pkg.author,
    authorship: { origin: 'user' },
    steps: [...pkg.steps],
    manifest: pkg.manifest,
    configSchema: pkg.configSchema,
    runtimeDependencies: [...pkg.runtimeDependencies],
    requiredTools: [...pkg.requiredTools],
    docs: pkg.docs,
    createdAt: now,
    updatedAt: now,
  };

  await deps.draftRepo.put(draft);

  return draft;
}

export async function preparePublishPayload(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<{ payload: Record<string, unknown>; valid: boolean; errors: string[] }> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  if (pkg.sourceType === 'private') {
    throw new Error('Cannot publish private skills');
  }

  const exportPkg = await exportSkill(
    { draftRepo: deps.draftRepo, packageRepo: deps.packageRepo, idGen: deps.idGen, tsGen: deps.tsGen },
    skillId,
  );

  return deps.remoteAdapter.preparePublishPayload(exportPkg);
}

export async function checkForUpdates(deps: MarketplaceServiceDeps): Promise<void> {
  const allInstalled = await deps.installedSkillRepo.getAll();

  for (const record of allInstalled) {
    try {
      const latestVersion = await deps.remoteAdapter.getLatestVersion(record.marketplaceId);

      await deps.installedSkillRepo.put({
        ...record,
        latestVersion,
        lastCheckedAt: deps.tsGen(),
      });

      if (latestVersion !== record.installedVersion) {
        const pkg = await deps.packageRepo.get(record.skillId);
        if (pkg && pkg.lifecycleState !== 'disabled') {
          await deps.packageRepo.put({
            ...pkg,
            lifecycleState: 'update_available',
            updatedAt: deps.tsGen(),
          });
        }
      }
    } catch {
      // Graceful degradation: skip skills whose remote check fails
    }
  }
}
