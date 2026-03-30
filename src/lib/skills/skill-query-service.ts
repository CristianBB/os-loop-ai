import type { UUIDv7 } from '@/types';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
} from '@/lib/db/repositories/interfaces';
import type {
  SkillFamilyListItem,
  SkillVersionListItem,
  SkillInstanceListItem,
  SkillFamilyDetailView,
  SkillInstanceUpgradeResult,
} from '@/types/skill-read-models';
import type { SkillInstance } from '@/types/skill-instance';
import type { SkillVersion } from '@/types/skill-version';
import type { SecretRequirementDefinition } from '@/types/secret-binding';
import { checkVersionCompatibility } from './skill-version-compatibility';
import { MissingSkillDefinitionError } from './skill-errors';

export interface SkillQueryDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
}

/**
 * Returns one enriched row per non-archived SkillDefinition in the workspace.
 */
export async function getSkillFamilyList(
  deps: SkillQueryDeps,
  workspaceId: string,
): Promise<SkillFamilyListItem[]> {
  const allDefs = await deps.definitionRepo.getAll();
  const workspaceDefs = allDefs.filter(
    (d) => d.workspaceId === workspaceId && d.lifecycleStatus !== 'archived',
  );

  const results: SkillFamilyListItem[] = [];

  for (const def of workspaceDefs) {
    const instances = await deps.instanceRepo.getByDefinitionId(def.id);

    let latestVersion: string | null = null;
    let latestVersionRecord = undefined as Awaited<ReturnType<typeof deps.versionRepo.get>>;
    if (def.latestVersionId) {
      latestVersionRecord = await deps.versionRepo.get(def.latestVersionId);
      latestVersion = latestVersionRecord?.version ?? null;
    }

    const readyInstanceCount = instances.filter((i) => i.status === 'ready').length;
    const needsReconfigurationInstanceCount = instances.filter(
      (i) => i.status === 'needs_reconfiguration',
    ).length;

    const hasViews = (latestVersionRecord?.manifest?.views?.length ?? 0) > 0
      && latestVersionRecord?.uiModuleSource != null;

    results.push({
      skillDefinitionId: def.id,
      slug: def.slug,
      displayName: def.displayName,
      description: def.description,
      sourceType: def.sourceType,
      lifecycleStatus: def.lifecycleStatus,
      latestVersion,
      instanceCount: instances.length,
      readyInstanceCount,
      needsReconfigurationInstanceCount,
      defaultInstanceId: def.defaultInstanceId,
      workspaceSupport: latestVersionRecord?.manifest?.workspaceSupport ?? 'none',
      hasViews,
      bridgeRequirement: latestVersionRecord?.manifest?.bridgeRequirement ?? 'never',
      updatedAt: def.updatedAt,
    });
  }

  return results;
}

/**
 * Returns the complete detail view for a skill family.
 */
export async function getSkillFamilyDetail(
  deps: SkillQueryDeps,
  workspaceId: string,
  definitionId: UUIDv7,
): Promise<SkillFamilyDetailView> {
  const def = await deps.definitionRepo.get(definitionId);
  if (!def) {
    throw new MissingSkillDefinitionError(definitionId);
  }

  const instances = await deps.instanceRepo.getByDefinitionId(def.id);
  const versions = await deps.versionRepo.getByDefinitionId(def.id);

  // Build version map for lookups
  const versionMap = new Map(versions.map((v) => [v.id, v]));

  let latestVersion: string | null = null;
  if (def.latestVersionId) {
    const ver = versionMap.get(def.latestVersionId);
    latestVersion = ver?.version ?? null;
  }

  const readyInstanceCount = instances.filter((i) => i.status === 'ready').length;
  const needsReconfigurationInstanceCount = instances.filter(
    (i) => i.status === 'needs_reconfiguration',
  ).length;

  // Resolve workspace support and views from latest version manifest
  const latestVersionRecord = def.latestVersionId ? versionMap.get(def.latestVersionId) : undefined;
  const workspaceSupport = latestVersionRecord?.manifest?.workspaceSupport ?? 'none';
  const hasViews = (latestVersionRecord?.manifest?.views?.length ?? 0) > 0
    && latestVersionRecord?.uiModuleSource != null;

  const family: SkillFamilyListItem = {
    skillDefinitionId: def.id,
    slug: def.slug,
    displayName: def.displayName,
    description: def.description,
    sourceType: def.sourceType,
    lifecycleStatus: def.lifecycleStatus,
    latestVersion,
    instanceCount: instances.length,
    readyInstanceCount,
    needsReconfigurationInstanceCount,
    defaultInstanceId: def.defaultInstanceId,
    workspaceSupport,
    hasViews,
    bridgeRequirement: latestVersionRecord?.manifest?.bridgeRequirement ?? 'never',
    updatedAt: def.updatedAt,
  };

  const versionItems = buildVersionListItems(versions);
  const instanceItems = await buildInstanceListItems(deps, instances, versionMap);

  const secretRequirementsByVersion: Record<string, SecretRequirementDefinition[]> = {};
  for (const ver of versions) {
    if (ver.secretRequirements.length > 0) {
      secretRequirementsByVersion[ver.id] = ver.secretRequirements;
    }
  }

  return {
    family,
    versions: versionItems,
    instances: instanceItems,
    secretRequirementsByVersion,
    defaultInstanceId: def.defaultInstanceId,
  };
}

/**
 * Returns version list items for a definition, sorted by createdAt descending.
 */
export async function getSkillVersionList(
  deps: SkillQueryDeps,
  definitionId: UUIDv7,
): Promise<SkillVersionListItem[]> {
  const versions = await deps.versionRepo.getByDefinitionId(definitionId);
  return buildVersionListItems(versions);
}

/**
 * Returns instance list items for a definition, with enriched missing counts.
 */
export async function getSkillInstanceList(
  deps: SkillQueryDeps,
  definitionId: UUIDv7,
): Promise<SkillInstanceListItem[]> {
  const instances = await deps.instanceRepo.getByDefinitionId(definitionId);
  const versions = await deps.versionRepo.getByDefinitionId(definitionId);
  const versionMap = new Map(versions.map((v) => [v.id, v]));
  return buildInstanceListItems(deps, instances, versionMap);
}

/**
 * Builds a structured upgrade result for switching an instance to a new version.
 */
export async function buildInstanceUpgradeResult(
  deps: SkillQueryDeps,
  instanceId: UUIDv7,
  targetVersionId: UUIDv7,
): Promise<SkillInstanceUpgradeResult> {
  const instance = await deps.instanceRepo.get(instanceId);
  if (!instance) {
    throw new MissingSkillDefinitionError(instanceId, 'instance');
  }

  const oldVersion = await deps.versionRepo.get(instance.selectedVersionId);
  const newVersion = await deps.versionRepo.get(targetVersionId);
  if (!newVersion) {
    throw new MissingSkillDefinitionError(targetVersionId, 'version');
  }

  const existingBindings = await deps.secretBindingRepo.getByInstanceId(instanceId);
  const existingKeys = existingBindings
    .filter((b) => b.status === 'active')
    .map((b) => b.requirementKey);

  const compatibility = checkVersionCompatibility(
    oldVersion?.secretRequirements ?? [],
    newVersion.secretRequirements,
    oldVersion?.configSchema ?? null,
    newVersion.configSchema,
    existingKeys,
  );

  // Compute config key changes
  const oldConfigRequired = extractRequiredConfigKeys(oldVersion?.configSchema ?? null);
  const newConfigRequired = extractRequiredConfigKeys(newVersion.configSchema);
  const existingConfigKeys = new Set(Object.keys(instance.configValues));

  const preservedConfigKeys: string[] = [];
  const missingConfigKeys: string[] = [];

  for (const key of newConfigRequired) {
    if (existingConfigKeys.has(key) && instance.configValues[key] !== undefined && instance.configValues[key] !== null && instance.configValues[key] !== '') {
      preservedConfigKeys.push(key);
    } else {
      missingConfigKeys.push(key);
    }
  }

  // Filter out the internal config schema marker from missing requirements
  const missingRequirementKeys = compatibility.missingRequirements.filter(
    (k) => k !== '__config_schema_changed__',
  );

  const userActionRequired = missingRequirementKeys.length > 0 ||
    compatibility.invalidatedBindings.length > 0 ||
    missingConfigKeys.length > 0;

  const resultingStatus: 'ready' | 'needs_reconfiguration' = userActionRequired
    ? 'needs_reconfiguration'
    : 'ready';

  return {
    skillInstanceId: instanceId,
    previousVersionId: instance.selectedVersionId,
    targetVersionId,
    preservedBindingKeys: compatibility.preservedBindings,
    missingRequirementKeys,
    invalidatedBindingKeys: compatibility.invalidatedBindings,
    preservedConfigKeys,
    missingConfigKeys,
    resultingStatus,
    userActionRequired,
  };
}

// --- Internal helpers ---

function buildVersionListItems(versions: SkillVersion[]): SkillVersionListItem[] {
  return versions
    .map((v) => ({
      skillVersionId: v.id,
      version: v.version,
      status: v.status,
      changelog: v.changelog,
      createdAt: v.createdAt,
      createdBy: v.createdBy,
      compatibilityHash: v.compatibilityHash,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function buildInstanceListItems(
  deps: SkillQueryDeps,
  instances: SkillInstance[],
  versionMap: Map<string, SkillVersion>,
): Promise<SkillInstanceListItem[]> {
  const results: SkillInstanceListItem[] = [];

  for (const inst of instances) {
    const ver = versionMap.get(inst.selectedVersionId);
    const selectedVersion = ver?.version ?? 'unknown';

    const missingSecretRequirementCount = ver
      ? await computeMissingSecretCount(deps, inst.id, ver.secretRequirements)
      : 0;

    const missingConfigRequirementCount = ver
      ? computeMissingConfigCount(ver.configSchema, inst.configValues)
      : 0;

    results.push({
      skillInstanceId: inst.id,
      instanceKey: inst.instanceKey,
      displayName: inst.displayName,
      purpose: inst.purpose,
      selectedVersion,
      status: inst.status,
      isDefault: inst.isDefault,
      missingSecretRequirementCount,
      missingConfigRequirementCount,
      updatedAt: inst.updatedAt,
      lastUsedAt: inst.lastUsedAt,
    });
  }

  return results;
}

async function computeMissingSecretCount(
  deps: SkillQueryDeps,
  instanceId: UUIDv7,
  secretRequirements: SecretRequirementDefinition[],
): Promise<number> {
  if (secretRequirements.length === 0) return 0;

  const bindings = await deps.secretBindingRepo.getByInstanceId(instanceId);
  const boundKeys = new Set(
    bindings.filter((b) => b.status === 'active').map((b) => b.requirementKey),
  );

  let count = 0;
  for (const req of secretRequirements) {
    if (req.required && !boundKeys.has(req.key)) {
      count++;
    }
  }
  return count;
}

function computeMissingConfigCount(
  configSchema: Record<string, unknown> | null,
  configValues: Record<string, unknown>,
): number {
  if (!configSchema) return 0;

  const required = extractRequiredConfigKeys(configSchema);
  let count = 0;
  for (const key of required) {
    const value = configValues[key];
    if (value === undefined || value === null || value === '') {
      count++;
    }
  }
  return count;
}

function extractRequiredConfigKeys(schema: Record<string, unknown> | null): string[] {
  if (!schema) return [];
  const typedSchema = schema as { required?: string[] };
  return typedSchema.required ?? [];
}
