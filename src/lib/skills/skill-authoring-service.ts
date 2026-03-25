import type {
  SkillPackage,
  SkillManifest,
  SkillAuthorshipMeta,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillPackageRepository } from '@/lib/db/repositories/interfaces';

export interface SkillAuthoringDeps {
  packageRepo: SkillPackageRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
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

export async function deleteDraft(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
): Promise<void> {
  await deps.packageRepo.delete(draftId);
}
