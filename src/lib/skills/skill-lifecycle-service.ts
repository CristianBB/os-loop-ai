import type { SkillPackage, SkillManifest, UUIDv7, IsoDateString } from '@/types';
import type { SkillPackageRepository, SkillDefinitionRepository, SkillVersionRepository, SkillInstanceRepository, TransactionRunner } from '@/lib/db/repositories/interfaces';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillRegistry } from './skill-registry';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import { validateSkillDraft, validateSkillVersion } from './skill-validation-service';
import { publishSkillVersion } from './skill-version-service';
import { MissingSkillDefinitionError } from './skill-errors';
import { electNewDefaultInstance } from './skill-orchestration-helpers';

// --- New domain model API ---

export interface NewSkillLifecycleDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

/**
 * Publishes a version and registers the default instance in the skill registry.
 */
export async function activateSkillV2(
  deps: NewSkillLifecycleDeps,
  versionId: UUIDv7,
): Promise<{ definition: SkillDefinition; version: SkillVersion; instance: SkillInstance }> {
  const version = await deps.versionRepo.get(versionId);
  if (!version) {
    throw new MissingSkillDefinitionError(versionId, 'version');
  }

  // Validate the version
  const validationResult = validateSkillVersion(version, { toolRegistry: deps.toolRegistry });
  if (!validationResult.valid) {
    throw new Error(`Skill validation failed: ${validationResult.errors.join('; ')}`);
  }

  // Publish the version (draft → ready)
  const published = await publishSkillVersion(
    { definitionRepo: deps.definitionRepo, versionRepo: deps.versionRepo, toolRegistry: deps.toolRegistry, idGen: deps.idGen, tsGen: deps.tsGen },
    versionId,
  );

  const definition = await deps.definitionRepo.get(version.skillDefinitionId);
  if (!definition) {
    throw new MissingSkillDefinitionError(version.skillDefinitionId);
  }

  // Get or create default instance
  let instance: SkillInstance | undefined;
  if (definition.defaultInstanceId) {
    instance = await deps.instanceRepo.get(definition.defaultInstanceId);
  }

  if (!instance) {
    // Create a default instance
    const now = deps.tsGen();
    instance = {
      id: deps.idGen(),
      workspaceId: definition.workspaceId,
      skillDefinitionId: definition.id,
      selectedVersionId: published.id,
      instanceKey: definition.slug,
      displayName: definition.displayName,
      purpose: null,
      status: 'ready',
      isDefault: true,
      configValues: {},
      lastValidationAt: null,
      lastUsedAt: null,
      archivedAt: null,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    };
    await deps.instanceRepo.put(instance);

    // Update definition to point to default instance
    await deps.definitionRepo.put({
      ...definition,
      defaultInstanceId: instance.id,
      updatedAt: now,
    });
  } else {
    // Update instance to point to new version
    instance = {
      ...instance,
      selectedVersionId: published.id,
      status: 'ready',
      updatedAt: deps.tsGen(),
    };
    await deps.instanceRepo.put(instance);
  }

  // Register in skill registry
  deps.skillRegistry.register(definition, published, instance);

  return { definition, version: published, instance };
}

/**
 * Disables a skill instance by setting its status to 'disabled' and unregistering it.
 */
export async function disableSkillInstance(
  deps: NewSkillLifecycleDeps,
  instanceId: UUIDv7,
): Promise<SkillInstance> {
  const instance = await deps.instanceRepo.get(instanceId);
  if (!instance) {
    throw new MissingSkillDefinitionError(instanceId, 'instance');
  }

  const updated: SkillInstance = {
    ...instance,
    status: 'disabled',
    updatedAt: deps.tsGen(),
  };

  await deps.instanceRepo.put(updated);
  deps.skillRegistry.unregister(instanceId);

  // If this was the default instance, elect a new one
  if (instance.isDefault) {
    await electNewDefaultInstance(
      {
        definitionRepo: deps.definitionRepo,
        versionRepo: deps.versionRepo,
        instanceRepo: deps.instanceRepo,
        transactionRunner: deps.transactionRunner,
      },
      instance.skillDefinitionId,
      deps.tsGen,
    );
  }

  return updated;
}

/**
 * Enables a disabled skill instance by setting its status to 'ready' and registering it.
 */
export async function enableSkillInstance(
  deps: NewSkillLifecycleDeps,
  instanceId: UUIDv7,
): Promise<SkillInstance> {
  const instance = await deps.instanceRepo.get(instanceId);
  if (!instance) {
    throw new MissingSkillDefinitionError(instanceId, 'instance');
  }

  const definition = await deps.definitionRepo.get(instance.skillDefinitionId);
  if (!definition) {
    throw new MissingSkillDefinitionError(instance.skillDefinitionId);
  }

  const version = await deps.versionRepo.get(instance.selectedVersionId);
  if (!version) {
    throw new MissingSkillDefinitionError(instance.selectedVersionId, 'version');
  }

  const updated: SkillInstance = {
    ...instance,
    status: 'ready',
    updatedAt: deps.tsGen(),
  };

  await deps.instanceRepo.put(updated);
  deps.skillRegistry.register(definition, version, updated);

  return updated;
}

// --- Legacy API ---

export interface SkillLifecycleDeps {
  packageRepo: SkillPackageRepository;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

/** @deprecated Use activateSkillV2 instead */
export async function activateSkill(
  deps: SkillLifecycleDeps,
  draftId: UUIDv7,
): Promise<SkillPackage> {
  const draft = await deps.packageRepo.get(draftId);
  if (!draft) {
    throw new Error(`Draft not found: ${draftId}`);
  }

  if (draft.lifecycleState !== 'draft') {
    throw new Error(`Skill is not in draft state: ${draftId}`);
  }

  const validationResult = validateSkillDraft(draft, { toolRegistry: deps.toolRegistry });
  if (!validationResult.valid) {
    throw new Error(`Skill validation failed: ${validationResult.errors.join('; ')}`);
  }

  const now = deps.tsGen();
  const activated: SkillPackage = {
    ...draft,
    lifecycleState: 'ready',
    installedAt: now,
    updatedAt: now,
  };

  await deps.packageRepo.put(activated);
  deps.skillRegistry.registerLegacy(activated);

  return activated;
}

/** @deprecated Use disableSkillInstance instead */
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

/** @deprecated Use enableSkillInstance instead */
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
  deps.skillRegistry.registerLegacy(updated);

  return updated;
}
