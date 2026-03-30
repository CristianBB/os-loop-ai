import type { UUIDv7, IsoDateString, SkillManifest } from '@/types';
import type { SkillVersion, SkillVersionStatus } from '@/types/skill-version';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SecretRequirementDefinition } from '@/types/secret-binding';
import type { SkillConfigSchema } from '@/types/skill-config-schema';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
} from '@/lib/db/repositories/interfaces';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { computeCompatibilityHash } from './skill-version-compatibility';
import {
  MissingSkillDefinitionError,
  DuplicateSkillVersionError,
  InvalidSemverError,
  InvalidSkillVersionStatusError,
} from './skill-errors';

export interface SkillVersionServiceDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface CreateSkillVersionInput {
  skillDefinitionId: UUIDv7;
  version: string;
  manifest: SkillManifest;
  moduleSource: string;
  configSchema?: SkillConfigSchema | null;
  secretRequirements?: SecretRequirementDefinition[];
  runtimeDependencies?: string[];
  requiredTools?: string[];
  docs?: string | null;
  changelog?: string | null;
  createdBy: 'user' | 'agent' | 'system';
}

const VALID_SEMVER = /^\d+\.\d+\.\d+$/;

/**
 * Adds a new version to an existing SkillDefinition.
 * Never creates a new SkillDefinition.
 */
export async function createSkillVersion(
  deps: SkillVersionServiceDeps,
  input: CreateSkillVersionInput,
): Promise<SkillVersion> {
  if (!VALID_SEMVER.test(input.version)) {
    throw new InvalidSemverError(input.version);
  }

  const def = await deps.definitionRepo.get(input.skillDefinitionId);
  if (!def) {
    throw new MissingSkillDefinitionError(input.skillDefinitionId);
  }

  // Check for duplicate version
  const existing = await deps.versionRepo.getByDefinitionId(input.skillDefinitionId);
  const duplicate = existing.find((v) => v.version === input.version);
  if (duplicate) {
    throw new DuplicateSkillVersionError(input.version, def.slug, input.skillDefinitionId);
  }

  const now = deps.tsGen();
  const secretReqs = input.secretRequirements ?? [];

  const version: SkillVersion = {
    id: deps.idGen(),
    workspaceId: def.workspaceId,
    skillDefinitionId: input.skillDefinitionId,
    version: input.version,
    status: 'draft',
    manifest: input.manifest,
    moduleSource: input.moduleSource,
    compiledModule: null,
    uiModuleSource: null,
    configSchema: input.configSchema ?? null,
    secretRequirements: secretReqs,
    capabilitySummary: input.manifest.capabilities ?? [],
    changelog: input.changelog ?? null,
    compatibilityHash: computeCompatibilityHash(secretReqs),
    runtimeDependencies: input.runtimeDependencies ?? [],
    requiredTools: input.requiredTools ?? [],
    docs: input.docs ?? null,
    createdBy: input.createdBy,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };

  await deps.versionRepo.put(version);
  return version;
}

/**
 * Publishes a draft version → status becomes 'ready'.
 * Updates the parent definition's latestVersionId.
 */
export async function publishSkillVersion(
  deps: SkillVersionServiceDeps,
  versionId: UUIDv7,
): Promise<SkillVersion> {
  const ver = await deps.versionRepo.get(versionId);
  if (!ver) {
    throw new MissingSkillDefinitionError(versionId, 'version');
  }

  if (ver.status !== 'draft' && ver.status !== 'validated') {
    throw new InvalidSkillVersionStatusError(versionId, ver.status, ['draft', 'validated']);
  }

  const now = deps.tsGen();
  const published: SkillVersion = {
    ...ver,
    status: 'ready',
    updatedAt: now,
  };

  await deps.versionRepo.put(published);

  // Update parent definition's latestVersionId
  const def = await deps.definitionRepo.get(ver.skillDefinitionId);
  if (def) {
    const updated: SkillDefinition = {
      ...def,
      latestVersionId: versionId,
      lifecycleStatus: 'ready',
      updatedAt: now,
    };
    await deps.definitionRepo.put(updated);
  }

  return published;
}

/**
 * Marks a version as deprecated.
 */
export async function deprecateSkillVersion(
  deps: SkillVersionServiceDeps,
  versionId: UUIDv7,
): Promise<SkillVersion> {
  const ver = await deps.versionRepo.get(versionId);
  if (!ver) {
    throw new MissingSkillDefinitionError(versionId, 'version');
  }

  const updated: SkillVersion = {
    ...ver,
    status: 'deprecated',
    updatedAt: deps.tsGen(),
  };

  await deps.versionRepo.put(updated);
  return updated;
}
