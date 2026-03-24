import type { SkillPackage, SkillManifest, UUIDv7, IsoDateString } from '@/types';
import type { SkillDraftRepository, SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillRegistry } from './skill-registry';
import { validateSkillDraft } from './skill-validation-service';

export interface SkillLifecycleDeps {
  draftRepo: SkillDraftRepository;
  packageRepo: SkillPackageRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export async function activateSkill(
  deps: SkillLifecycleDeps,
  draftId: UUIDv7,
): Promise<SkillPackage> {
  const draft = await deps.draftRepo.get(draftId);
  if (!draft) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  const validationResult = validateSkillDraft(draft, { toolRegistry: deps.toolRegistry });
  if (!validationResult.valid) {
    throw new Error(`Skill validation failed: ${validationResult.errors.join('; ')}`);
  }

  const now = deps.tsGen();
  const pkg: SkillPackage = {
    id: deps.idGen(),
    name: draft.name,
    description: draft.description,
    version: draft.version,
    sourceType: draft.sourceType,
    lifecycleState: 'ready',
    sourceRepositoryUrl: null,
    author: draft.author,
    authorship: draft.authorship,
    manifest: draft.manifest as SkillManifest,
    moduleSource: draft.moduleSource,
    compiledModule: null,
    config: null,
    configSchema: draft.configSchema,
    runtimeDependencies: draft.runtimeDependencies,
    requiredTools: draft.requiredTools,
    docs: draft.docs,
    trustMetadata: null,
    installedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(pkg);
  deps.skillRegistry.register(pkg);

  return pkg;
}

export async function disableSkill(
  deps: SkillLifecycleDeps,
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

export async function enableSkill(
  deps: SkillLifecycleDeps,
  skillId: UUIDv7,
): Promise<SkillPackage> {
  const pkg = await deps.packageRepo.get(skillId);
  if (!pkg) {
    throw new Error(`Skill package not found: ${skillId}`);
  }

  const updated: SkillPackage = {
    ...pkg,
    lifecycleState: 'installed',
    updatedAt: deps.tsGen(),
  };

  await deps.packageRepo.put(updated);
  deps.skillRegistry.register(updated);

  return updated;
}
