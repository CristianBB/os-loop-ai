import type {
  SkillPackage,
  SkillManifest,
  SkillAuthorshipMeta,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillPackageRepository, TransactionRunner } from '@/lib/db/repositories/interfaces';
import type { SkillDefinitionRepository, SkillVersionRepository, SkillInstanceRepository } from '@/lib/db/repositories/interfaces';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';
import { createSkillDefinition } from './skill-definition-service';
import { createSkillVersion } from './skill-version-service';

export interface SkillAuthoringDeps {
  packageRepo: SkillPackageRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface NewSkillAuthoringDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

export interface CreateDraftInput {
  name: string;
  description: string;
  moduleSource: string;
  manifest?: Partial<SkillManifest>;
  authorship: SkillAuthorshipMeta;
  author: string;
}

export interface UpdateDraftInput {
  name?: string;
  description?: string;
  moduleSource?: string;
  manifest?: Partial<SkillManifest>;
  configSchema?: Record<string, unknown> | null;
  runtimeDependencies?: string[];
  requiredTools?: string[];
  docs?: string | null;
}

const VALID_SEMVER = /^\d+\.\d+\.\d+$/;

/**
 * Creates a new skill draft using the new domain model (Definition + Version).
 */
export async function createDraftV2(
  deps: NewSkillAuthoringDeps,
  input: CreateDraftInput,
): Promise<{ definitionId: UUIDv7; versionId: UUIDv7 }> {
  const sourceType = input.authorship.origin === 'agent' ? 'generated' : 'local';
  const slug = toKebabCase(input.name);

  const { definition, version } = await createSkillDefinition(
    {
      definitionRepo: deps.definitionRepo,
      versionRepo: deps.versionRepo,
      instanceRepo: deps.instanceRepo,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
      transactionRunner: deps.transactionRunner,
    },
    {
      slug,
      displayName: input.name,
      description: input.description,
      sourceType,
      initialVersion: {
        version: '0.1.0',
        manifest: buildFullManifest(input.manifest),
        moduleSource: input.moduleSource,
        createdBy: input.authorship.origin === 'agent' ? 'agent' : 'user',
      },
    },
  );

  return { definitionId: definition.id, versionId: version!.id };
}

/**
 * Updates a draft version in the new domain model.
 */
export async function updateDraftV2(
  deps: NewSkillAuthoringDeps,
  versionId: UUIDv7,
  changes: UpdateDraftInput,
): Promise<void> {
  const existing = await deps.versionRepo.get(versionId);
  if (!existing) {
    throw new Error(`Draft version not found: ${versionId}`);
  }

  if (existing.status !== 'draft') {
    throw new Error(`Cannot update non-draft version: ${versionId}`);
  }

  const updated = {
    ...existing,
    ...(changes.moduleSource !== undefined && { moduleSource: changes.moduleSource }),
    ...(changes.manifest !== undefined && { manifest: buildFullManifest(changes.manifest) }),
    ...(changes.configSchema !== undefined && { configSchema: changes.configSchema }),
    ...(changes.runtimeDependencies !== undefined && { runtimeDependencies: changes.runtimeDependencies }),
    ...(changes.requiredTools !== undefined && { requiredTools: changes.requiredTools }),
    ...(changes.docs !== undefined && { docs: changes.docs }),
    updatedAt: deps.tsGen(),
  };

  await deps.versionRepo.put(updated);

  // If name/description changed, update the definition too
  if (changes.name !== undefined || changes.description !== undefined) {
    const def = await deps.definitionRepo.get(existing.skillDefinitionId);
    if (def) {
      const updatedDef = {
        ...def,
        ...(changes.name !== undefined && { displayName: changes.name, slug: toKebabCase(changes.name) }),
        ...(changes.description !== undefined && { description: changes.description }),
        updatedAt: deps.tsGen(),
      };
      await deps.definitionRepo.put(updatedDef);
    }
  }
}

/**
 * Deletes a draft version. If it's the only version, also deletes the definition.
 */
export async function deleteDraftV2(
  deps: NewSkillAuthoringDeps,
  versionId: UUIDv7,
): Promise<void> {
  const version = await deps.versionRepo.get(versionId);
  if (!version) return;

  await deps.versionRepo.delete(versionId);

  // If no more versions remain, delete the definition
  const remaining = await deps.versionRepo.getByDefinitionId(version.skillDefinitionId);
  if (remaining.length === 0) {
    await deps.definitionRepo.delete(version.skillDefinitionId);
  }
}

// --- Legacy API (delegates to SkillPackageRepository) ---

/** @deprecated Use createDraftV2 instead */
export async function createDraft(
  deps: SkillAuthoringDeps,
  input: CreateDraftInput,
): Promise<SkillPackage> {
  const now = deps.tsGen();
  const draft: SkillPackage = {
    id: deps.idGen(),
    name: input.name,
    description: input.description,
    version: '0.1.0',
    sourceType: input.authorship.origin === 'agent' ? 'generated' : 'local',
    lifecycleState: 'draft',
    sourceRepositoryUrl: null,
    author: input.author,
    authorship: input.authorship,
    moduleSource: input.moduleSource,
    manifest: input.manifest ?? {},
    uiModuleSource: null,
    compiledModule: null,
    config: null,
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    trustMetadata: null,
    installedAt: null,
    forkedFrom: null,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(draft);
  return draft;
}

/** @deprecated Use updateDraftV2 instead */
export async function updateDraft(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
  changes: UpdateDraftInput,
): Promise<SkillPackage> {
  const existing = await deps.packageRepo.get(draftId);
  if (!existing) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  const updated: SkillPackage = {
    ...existing,
    ...(changes.name !== undefined && { name: changes.name }),
    ...(changes.description !== undefined && { description: changes.description }),
    ...(changes.moduleSource !== undefined && { moduleSource: changes.moduleSource }),
    ...(changes.manifest !== undefined && { manifest: changes.manifest }),
    ...(changes.configSchema !== undefined && { configSchema: changes.configSchema }),
    ...(changes.runtimeDependencies !== undefined && { runtimeDependencies: changes.runtimeDependencies }),
    ...(changes.requiredTools !== undefined && { requiredTools: changes.requiredTools }),
    ...(changes.docs !== undefined && { docs: changes.docs }),
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updated);
  return updated;
}

/** @deprecated Use new version service instead */
export async function versionDraft(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
  newVersion: string,
): Promise<SkillPackage> {
  if (!VALID_SEMVER.test(newVersion)) {
    throw new Error(`Invalid semver version: ${newVersion}`);
  }

  const existing = await deps.packageRepo.get(draftId);
  if (!existing) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  const updated: SkillPackage = {
    ...existing,
    version: newVersion,
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updated);
  return updated;
}

/** @deprecated */
export async function markAuthorship(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
  authorship: SkillAuthorshipMeta,
): Promise<SkillPackage> {
  const existing = await deps.packageRepo.get(draftId);
  if (!existing) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  const updated: SkillPackage = {
    ...existing,
    authorship,
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updated);
  return updated;
}

/** @deprecated Use deleteDraftV2 instead */
export async function deleteDraft(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
): Promise<void> {
  await deps.packageRepo.delete(draftId);
}

// --- Helpers ---

function toKebabCase(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildFullManifest(partial?: Partial<SkillManifest>): SkillManifest {
  return normalizeManifest({
    schemaVersion: '2.0',
    capabilities: [],
    requiredBindings: [],
    permissions: [],
    inputSchema: {},
    outputSchema: {},
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
    ...(partial ?? {}),
  });
}
