import type {
  UUIDv7,
  IsoDateString,
  SkillPackage,
  SkillManifest,
  ForkOriginMetadata,
  MarketplaceSearchResult,
  MarketplaceSearchSourceStatus,
  MarketplaceCompatibilityReport,
  MarketplaceTrustReport,
  MarketplaceInstallPlan,
  MarketplaceInstallApproval,
  MarketplacePublicationPayload,
  CompatibilityStatus,
  InstalledSkillRecord,
  SkillUpdateRecord,
  MarketplaceRepositorySource,
  MarketplaceRepositorySkillRef,
} from '@/types';
import type { RepositorySkillEntry } from '@/types/marketplace-repository';
import type {
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  SkillPackageRepository,
  RepositorySourceRepository,
} from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { checkSkillCompatibility } from '@/lib/skills/skill-compatibility-service';
import type { SkillPlatformDeps } from '@/lib/skills/skill-platform-service';
import { checkPlatformCompatibility, checkBridgeRequirement, resolveCurrentPlatform } from '@/lib/skills/skill-platform-service';
import { exportSkill } from '@/lib/skills/skill-import-export-service';
import type { MarketplaceRepositoryAdapter } from './marketplace-repository-adapter';
import type { BridgePlatform } from '@/lib/bridge/contracts/protocol';
import type { BridgeRequirement } from '@/types/skill-manifest';

export interface MarketplaceServiceDeps {
  repositoryAdapter: MarketplaceRepositoryAdapter;
  repositorySourceRepo: RepositorySourceRepository;
  installedSkillRepo: InstalledSkillRepository;
  updateRecordRepo: SkillUpdateRecordRepository;
  cachedMetaRepo: MarketplaceCachedMetaRepository;
  packageRepo: SkillPackageRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  platformDeps?: SkillPlatformDeps;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export function evaluateCompatibility(
  deps: MarketplaceServiceDeps,
  manifest: SkillManifest,
  requiredTools: string[],
): MarketplaceCompatibilityReport {
  const localCheck = checkSkillCompatibility(
    { toolRegistry: deps.toolRegistry, platformDeps: deps.platformDeps },
    manifest,
    requiredTools,
  );

  const blockers: string[] = [];
  const warnings: string[] = [...localCheck.warnings];

  for (const issue of localCheck.issues) {
    if (issue.includes('not available') || issue.includes('supports') || issue.includes('requires')) {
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

function evaluateCompatibilityFromEntry(
  deps: MarketplaceServiceDeps,
  entry: RepositorySkillEntry,
): MarketplaceCompatibilityReport {
  const minimalManifest: SkillManifest = {
    schemaVersion: '2.0',
    capabilities: [],
    requiredBindings: [],
    permissions: [],
    inputSchema: {},
    outputSchema: {},
    compatibilityRequirements: entry.compatibilityRequirements ?? [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: {
      isolation: 'standard',
      maxExecutionMs: 30_000,
      maxMemoryMB: 128,
      allowedGlobals: [],
      networkRules: [],
    },
    supportedPlatforms: (entry.supportedPlatforms ?? []) as BridgePlatform[],
    bridgeRequirement: (entry.bridgeRequirement as BridgeRequirement) ?? undefined,
  };
  return evaluateCompatibility(deps, minimalManifest, entry.compatibilityRequirements ?? []);
}

function sourceToSkillRef(
  source: MarketplaceRepositorySource,
  entry: { name: string; description: string; version: string; author: string; folderPath: string; tags: string[] },
): MarketplaceRepositorySkillRef {
  return {
    sourceRepositoryId: source.id,
    sourceRepositoryLabel: source.label,
    sourceRepositoryUrl: source.remoteUrl,
    skillSlug: entry.name,
    folderPath: entry.folderPath,
    version: entry.version,
    title: entry.name,
    shortDescription: entry.description,
    tags: entry.tags,
    publisher: { name: entry.author },
    trust: {
      isOfficial: source.isOfficial,
      securityStatus: 'unaudited',
      repositoryStars: null,
      lastCommitAt: null,
    },
    compatibility: null,
    manifestResolved: false,
    moduleSourceResolved: false,
  };
}

export function computeSearchRelevance(
  entry: { name: string; description: string },
  query: string,
  sourcePriority: number,
): number {
  if (query === '') {
    return sourcePriority * 0.001;
  }

  const lowerQuery = query.toLowerCase();
  const lowerName = entry.name.toLowerCase();

  if (lowerName === lowerQuery) {
    return 0 + sourcePriority * 0.001;
  }
  if (lowerName.includes(lowerQuery)) {
    return 100 + sourcePriority * 0.001;
  }
  return 200 + sourcePriority * 0.001;
}

export async function searchRepositories(
  deps: MarketplaceServiceDeps,
  query: string,
  page: number,
  pageSize: number,
): Promise<MarketplaceSearchResult> {
  const allSources = await deps.repositorySourceRepo.getAll();
  const enabledSources = allSources.filter((s) => s.enabled);
  const disabledSources = allSources.filter((s) => !s.enabled);
  const sortedSources = [...enabledSources].sort((a, b) => a.priority - b.priority);

  const sourcesSummary: MarketplaceSearchSourceStatus[] = [];
  const scoredResults: Array<{ ref: MarketplaceRepositorySkillRef; score: number }> = [];

  for (const source of sortedSources) {
    try {
      const entries = await deps.repositoryAdapter.listSkills(source.remoteUrl);
      const lowerQuery = query.toLowerCase();

      const matching = lowerQuery === ''
        ? entries
        : entries.filter(
            (entry) =>
              entry.name.toLowerCase().includes(lowerQuery) ||
              entry.description.toLowerCase().includes(lowerQuery),
          );

      for (const entry of matching) {
        const ref = sourceToSkillRef(source, entry);

        const hasCompatInfo = (entry.compatibilityRequirements && entry.compatibilityRequirements.length > 0) ||
          (entry.supportedPlatforms && entry.supportedPlatforms.length > 0) ||
          entry.bridgeRequirement;
        if (hasCompatInfo) {
          const report = evaluateCompatibilityFromEntry(deps, entry);
          ref.compatibility = { status: report.status, warnings: report.warnings };
        }

        const score = computeSearchRelevance(entry, query, source.priority);
        scoredResults.push({ ref, score });
      }

      sourcesSummary.push({
        sourceId: source.id,
        sourceLabel: source.label,
        status: 'success',
        resultCount: matching.length,
      });
    } catch (err) {
      sourcesSummary.push({
        sourceId: source.id,
        sourceLabel: source.label,
        status: 'error',
        resultCount: 0,
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  }

  for (const source of disabledSources) {
    sourcesSummary.push({
      sourceId: source.id,
      sourceLabel: source.label,
      status: 'disabled',
      resultCount: 0,
    });
  }

  scoredResults.sort((a, b) => a.score - b.score);

  const allResults = scoredResults.map((sr) => sr.ref);
  const totalCount = allResults.length;
  const start = (page - 1) * pageSize;
  const paged = allResults.slice(start, start + pageSize);

  for (const ref of paged) {
    await deps.cachedMetaRepo.put(ref);
  }

  return { query, results: paged, totalCount, page, pageSize, sourcesSummary };
}

export async function createRepositoryInstallPlan(
  deps: MarketplaceServiceDeps,
  sourceRepositoryId: string,
  skillSlug: string,
): Promise<MarketplaceInstallPlan> {
  const source = await deps.repositorySourceRepo.get(sourceRepositoryId);
  if (!source) {
    throw new Error(`Repository source not found: ${sourceRepositoryId}`);
  }

  const artifacts = await deps.repositoryAdapter.fetchSkillArtifacts(
    source.remoteUrl,
    skillSlug,
    'latest',
  );

  const compatibilityReport = evaluateCompatibility(
    deps,
    artifacts.manifest,
    artifacts.manifest.compatibilityRequirements,
  );

  const repoMeta = await deps.repositoryAdapter.getRepositoryMetadata(source.remoteUrl);

  const skillRef: MarketplaceRepositorySkillRef = {
    sourceRepositoryId: source.id,
    sourceRepositoryLabel: source.label,
    sourceRepositoryUrl: source.remoteUrl,
    skillSlug,
    folderPath: `skills/${skillSlug}`,
    version: artifacts.version,
    title: artifacts.name,
    shortDescription: artifacts.description,
    tags: [],
    publisher: { name: artifacts.author },
    trust: {
      isOfficial: source.isOfficial,
      securityStatus: 'unaudited',
      repositoryStars: repoMeta.stars,
      lastCommitAt: repoMeta.lastCommitAt,
    },
    compatibility: {
      status: compatibilityReport.status,
      warnings: compatibilityReport.warnings,
    },
    manifestResolved: true,
    moduleSourceResolved: true,
  };

  const trustReport: MarketplaceTrustReport = {
    skillId: skillSlug,
    verified: false,
    lastAuditedAt: null,
    securityStatus: 'unaudited',
    repositoryStars: repoMeta.stars,
    lastCommitAt: repoMeta.lastCommitAt,
    isOfficial: source.isOfficial,
  };

  const requiredPermissions = artifacts.manifest.permissions.map(
    (permission) => `${permission.kind}:${permission.scope}`,
  );

  return {
    sourceRepositoryId: source.id,
    skillRef,
    compatibilityReport: {
      ...compatibilityReport,
      skillId: skillSlug,
    },
    trustReport,
    requiredBindings: artifacts.manifest.requiredBindings.map((b) => b.name),
    requiredPermissions,
    requiresConfiguration: artifacts.configSchema !== null,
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

export async function installFromRepository(
  deps: MarketplaceServiceDeps,
  sourceRepositoryId: string,
  skillSlug: string,
  version: string,
  approval: MarketplaceInstallApproval,
): Promise<{ skillId: UUIDv7; version: string; sourceRepositoryId: string; sourceRepositoryUrl: string }> {
  const source = await deps.repositorySourceRepo.get(sourceRepositoryId);
  if (!source) {
    throw new Error(`Repository source not found: ${sourceRepositoryId}`);
  }

  const existing = await deps.installedSkillRepo.getBySkillSlug(skillSlug, sourceRepositoryId);
  if (existing) {
    throw new Error(`Skill "${skillSlug}" from ${source.remoteUrl} is already installed`);
  }

  const artifacts = await deps.repositoryAdapter.fetchSkillArtifacts(source.remoteUrl, skillSlug, version);

  const compatibilityReport = evaluateCompatibility(
    deps,
    artifacts.manifest,
    artifacts.manifest.compatibilityRequirements,
  );

  if (compatibilityReport.status === 'incompatible') {
    throw new Error(
      `Skill is incompatible: ${compatibilityReport.blockers.join('; ')}`,
    );
  }

  const requiredPermissions = artifacts.manifest.permissions.map(
    (p) => `${p.kind}:${p.scope}`,
  );
  const requiredBindings = artifacts.manifest.requiredBindings.map((b) => b.name);

  validateInstallApproval(
    {
      sourceRepositoryId: source.id,
      skillRef: {} as MarketplaceRepositorySkillRef,
      compatibilityReport: { ...compatibilityReport, skillId: skillSlug },
      trustReport: {} as MarketplaceTrustReport,
      requiredBindings,
      requiredPermissions,
      requiresConfiguration: artifacts.configSchema !== null,
      estimatedSize: null,
    },
    approval,
  );

  const repoMeta = await deps.repositoryAdapter.getRepositoryMetadata(source.remoteUrl);

  const now = deps.tsGen();
  const skillId = deps.idGen();

  const pkg: SkillPackage = {
    id: skillId,
    name: artifacts.name,
    description: artifacts.description,
    version: artifacts.version,
    sourceType: 'marketplace',
    lifecycleState: 'installed',
    sourceRepositoryUrl: source.remoteUrl,
    author: artifacts.author,
    authorship: { origin: 'user' },
    manifest: artifacts.manifest,
    moduleSource: artifacts.moduleSource,
    compiledModule: null,
    config: null,
    configSchema: artifacts.configSchema,
    runtimeDependencies: [],
    requiredTools: [],
    docs: artifacts.docs,
    trustMetadata: {
      verified: false,
      lastAuditedAt: null,
      securityStatus: 'unaudited',
      repositoryStars: repoMeta.stars,
      lastCommitAt: repoMeta.lastCommitAt,
      isOfficial: source.isOfficial,
    },
    installedAt: now,
    forkedFrom: null,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(pkg);
  deps.skillRegistry.registerLegacy(pkg);

  const record: InstalledSkillRecord = {
    skillId,
    sourceRepositoryId: source.id,
    sourceRepositoryUrl: source.remoteUrl,
    skillSlug,
    installedVersion: artifacts.version,
    latestVersion: artifacts.version,
    installedAt: now,
    lastCheckedAt: now,
  };

  await deps.installedSkillRepo.put(record);

  return { skillId, version: artifacts.version, sourceRepositoryId: source.id, sourceRepositoryUrl: source.remoteUrl };
}

export async function updateFromRepository(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<SkillUpdateRecord> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg || pkg.sourceType !== 'marketplace' || !pkg.sourceRepositoryUrl) {
    throw new Error(`Marketplace skill not found: ${skillId}`);
  }

  const installedRecord = await deps.installedSkillRepo.get(skillId);
  if (!installedRecord) {
    throw new Error(`Installed skill record not found: ${skillId}`);
  }

  const artifacts = await deps.repositoryAdapter.fetchSkillArtifacts(
    pkg.sourceRepositoryUrl,
    installedRecord.skillSlug,
    'latest',
  );

  const fromVersion = pkg.version;

  deps.skillRegistry.unregister(skillId);

  const updatedPkg: SkillPackage = {
    ...pkg,
    version: artifacts.version,
    moduleSource: artifacts.moduleSource,
    manifest: artifacts.manifest,
    runtimeDependencies: [],
    requiredTools: [],
    docs: artifacts.docs,
    lifecycleState: 'installed',
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updatedPkg);
  deps.skillRegistry.registerLegacy(updatedPkg);

  await deps.installedSkillRepo.put({
    ...installedRecord,
    installedVersion: artifacts.version,
    latestVersion: artifacts.version,
    lastCheckedAt: deps.tsGen(),
  });

  const updateRecord: SkillUpdateRecord = {
    id: deps.idGen(),
    skillId,
    sourceRepositoryId: installedRecord.sourceRepositoryId,
    sourceRepositoryUrl: installedRecord.sourceRepositoryUrl,
    fromVersion,
    toVersion: artifacts.version,
    changesDescription: `Updated from ${fromVersion} to ${artifacts.version}`,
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
): Promise<SkillPackage> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  let forkedFrom: ForkOriginMetadata | null = null;
  const installedRecord = await deps.installedSkillRepo.get(skillId);
  if (installedRecord) {
    forkedFrom = {
      sourceRepositoryId: installedRecord.sourceRepositoryId,
      sourceRepositoryUrl: installedRecord.sourceRepositoryUrl,
      skillSlug: installedRecord.skillSlug,
      originalVersion: pkg.version,
    };
  }

  const now = deps.tsGen();

  const draft: SkillPackage = {
    id: deps.idGen(),
    name: pkg.name,
    description: pkg.description,
    version: pkg.version,
    sourceType: 'local',
    lifecycleState: 'draft',
    sourceRepositoryUrl: null,
    author: pkg.author,
    authorship: { origin: 'user' },
    moduleSource: pkg.moduleSource,
    manifest: pkg.manifest,
    compiledModule: null,
    config: null,
    configSchema: pkg.configSchema,
    runtimeDependencies: [...pkg.runtimeDependencies],
    requiredTools: [...pkg.requiredTools],
    docs: pkg.docs,
    trustMetadata: null,
    installedAt: null,
    forkedFrom,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(draft);

  return draft;
}

export interface RepositoryArtifactExport {
  manifest: Record<string, unknown>;
  execution: Record<string, unknown>;
  executionDefinition: Record<string, unknown>;
  docs: string | null;
  configSchema: Record<string, unknown> | null;
}

export async function exportAsRepositoryArtifact(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
): Promise<RepositoryArtifactExport> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  if (pkg.sourceType === 'private') {
    throw new Error('Cannot export private skills');
  }

  const executionDef = { moduleSource: pkg.moduleSource };

  return {
    manifest: {
      name: pkg.name,
      description: pkg.description,
      version: pkg.version,
      author: pkg.author,
      capabilities: pkg.manifest.capabilities,
      requiredBindings: pkg.manifest.requiredBindings,
      permissions: pkg.manifest.permissions,
      inputSchema: pkg.manifest.inputSchema,
      outputSchema: pkg.manifest.outputSchema,
      compatibilityRequirements: pkg.manifest.compatibilityRequirements,
    },
    execution: executionDef,
    executionDefinition: executionDef,
    docs: pkg.docs,
    configSchema: pkg.configSchema,
  };
}

export async function preparePublicationPayload(
  deps: MarketplaceServiceDeps,
  skillId: UUIDv7,
  slug: string,
): Promise<MarketplacePublicationPayload> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  if (pkg.sourceType === 'private') {
    throw new Error('Cannot publish private skills');
  }

  return {
    slug,
    version: pkg.version,
    manifest: {
      name: pkg.name,
      description: pkg.description,
      version: pkg.version,
      author: pkg.author,
      capabilities: pkg.manifest.capabilities,
      requiredBindings: pkg.manifest.requiredBindings,
      permissions: pkg.manifest.permissions,
      inputSchema: pkg.manifest.inputSchema,
      outputSchema: pkg.manifest.outputSchema,
      compatibilityRequirements: pkg.manifest.compatibilityRequirements,
    },
    executionDefinition: { moduleSource: pkg.moduleSource },
    docs: pkg.docs,
    configSchema: pkg.configSchema,
    author: pkg.author,
    description: pkg.description,
  };
}

export async function checkForRepositoryUpdates(deps: MarketplaceServiceDeps): Promise<void> {
  const allInstalled = await deps.installedSkillRepo.getAll();

  for (const record of allInstalled) {
    try {
      const artifacts = await deps.repositoryAdapter.fetchSkillArtifacts(
        record.sourceRepositoryUrl,
        record.skillSlug,
        'latest',
      );

      await deps.installedSkillRepo.put({
        ...record,
        latestVersion: artifacts.version,
        lastCheckedAt: deps.tsGen(),
      });

      if (artifacts.version !== record.installedVersion) {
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
      // Graceful degradation: skip skills whose repository check fails
    }
  }
}
