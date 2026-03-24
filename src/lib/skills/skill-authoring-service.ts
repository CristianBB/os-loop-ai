import type {
  SkillDraft,
  SkillManifest,
  SkillAuthorshipMeta,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { SkillDraftRepository } from '@/lib/db/repositories/interfaces';

export interface SkillAuthoringDeps {
  draftRepo: SkillDraftRepository;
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
): Promise<SkillDraft> {
  const now = deps.tsGen();
  const draft: SkillDraft = {
    id: deps.idGen(),
    name: input.name,
    description: input.description,
    version: '0.1.0',
    sourceType: input.authorship.origin === 'agent' ? 'generated' : 'local',
    author: input.author,
    authorship: input.authorship,
    moduleSource: input.moduleSource,
    manifest: input.manifest ?? {},
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    forkedFrom: null,
    createdAt: now,
    updatedAt: now,
  };

  await deps.draftRepo.put(draft);
  return draft;
}

export async function updateDraft(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
  changes: UpdateDraftInput,
): Promise<SkillDraft> {
  const existing = await deps.draftRepo.get(draftId);
  if (!existing) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  const updated: SkillDraft = {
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

  await deps.draftRepo.put(updated);
  return updated;
}

export async function versionDraft(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
  newVersion: string,
): Promise<SkillDraft> {
  if (!VALID_SEMVER.test(newVersion)) {
    throw new Error(`Invalid semver version: ${newVersion}`);
  }

  const existing = await deps.draftRepo.get(draftId);
  if (!existing) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  const updated: SkillDraft = {
    ...existing,
    version: newVersion,
    updatedAt: deps.tsGen(),
  };

  await deps.draftRepo.put(updated);
  return updated;
}

export async function markAuthorship(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
  authorship: SkillAuthorshipMeta,
): Promise<SkillDraft> {
  const existing = await deps.draftRepo.get(draftId);
  if (!existing) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  const updated: SkillDraft = {
    ...existing,
    authorship,
    updatedAt: deps.tsGen(),
  };

  await deps.draftRepo.put(updated);
  return updated;
}

export async function deleteDraft(
  deps: SkillAuthoringDeps,
  draftId: UUIDv7,
): Promise<void> {
  await deps.draftRepo.delete(draftId);
}
