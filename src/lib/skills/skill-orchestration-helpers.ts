import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding, SecretRequirementDefinition } from '@/types/secret-binding';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  TransactionRunner,
} from '@/lib/db/repositories/interfaces';
import {
  DuplicateSkillSlugError,
  MissingSkillDefinitionError,
  DuplicateInstanceKeyError,
} from './skill-errors';

export interface OrchestrationHelperDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  transactionRunner: TransactionRunner;
}

/**
 * Resolves a definition by slug within a workspace.
 * Throws MissingSkillDefinitionError if not found.
 */
export async function resolveSkillDefinitionBySlug(
  deps: OrchestrationHelperDeps,
  workspaceId: string,
  slug: string,
): Promise<SkillDefinition> {
  const def = await deps.definitionRepo.getBySlug(workspaceId, slug);
  if (!def) {
    throw new MissingSkillDefinitionError(slug);
  }
  return def;
}

/**
 * Resolves the latest published (status=ready) version for a definition.
 * Falls back to latestVersionId on the definition if no ready version is found.
 * Throws MissingSkillDefinitionError if no version exists.
 */
export async function resolveLatestPublishedVersion(
  deps: OrchestrationHelperDeps,
  skillDefinitionId: UUIDv7,
): Promise<SkillVersion> {
  const versions = await deps.versionRepo.getByDefinitionId(skillDefinitionId);
  const readyVersions = versions
    .filter((v) => v.status === 'ready')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (readyVersions.length > 0) {
    return readyVersions[0];
  }

  // Fallback: any version sorted by creation (newest first)
  if (versions.length > 0) {
    const sorted = [...versions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sorted[0];
  }

  throw new MissingSkillDefinitionError(skillDefinitionId, 'version');
}

/**
 * Asserts that no SkillDefinition with the given slug exists in the workspace.
 * Throws DuplicateSkillSlugError if one does.
 */
export async function ensureUniqueSkillSlug(
  deps: OrchestrationHelperDeps,
  workspaceId: string,
  slug: string,
): Promise<void> {
  const existing = await deps.definitionRepo.getBySlug(workspaceId, slug);
  if (existing) {
    throw new DuplicateSkillSlugError(slug, workspaceId, existing.id);
  }
}

/**
 * Asserts that no SkillInstance with the given instanceKey exists in the workspace.
 * Throws DuplicateInstanceKeyError if one does.
 */
export async function ensureUniqueInstanceKey(
  deps: OrchestrationHelperDeps,
  workspaceId: string,
  instanceKey: string,
): Promise<void> {
  const existing = await deps.instanceRepo.getByInstanceKey(workspaceId, instanceKey);
  if (existing) {
    throw new DuplicateInstanceKeyError(instanceKey, workspaceId);
  }
}

/**
 * Ensures at most one non-archived instance is default for a SkillDefinition.
 *
 * Rules:
 * 1. If no instances exist for the definition yet, the new instance becomes default.
 * 2. If isDefault is explicitly true, clears existing default and sets this one.
 * 3. If isDefault is not set and no default exists, auto-sets this as default.
 *
 * Returns true if the instance was set as default.
 */
export async function ensureSingleDefaultInstance(
  deps: OrchestrationHelperDeps,
  skillDefinitionId: UUIDv7,
  newInstanceId: UUIDv7,
  isDefault: boolean | undefined,
  tsGen: () => IsoDateString,
): Promise<boolean> {
  const instances = await deps.instanceRepo.getByDefinitionId(skillDefinitionId);
  const otherInstances = instances.filter((i) => i.id !== newInstanceId);
  const currentDefault = otherInstances.find(
    (i) => i.isDefault && i.status !== 'archived' && i.status !== 'disabled',
  );

  // Auto-default: first instance or no active default exists
  const shouldBeDefault = isDefault === true || (isDefault === undefined && !currentDefault);

  if (!shouldBeDefault) {
    return false;
  }

  await deps.transactionRunner.run(
    ['skillInstances', 'skillDefinitions'],
    'rw',
    async () => {
      // Clear existing default
      if (currentDefault) {
        await deps.instanceRepo.put({
          ...currentDefault,
          isDefault: false,
          updatedAt: tsGen(),
        });
      }

      // Update definition's defaultInstanceId
      const def = await deps.definitionRepo.get(skillDefinitionId);
      if (def) {
        await deps.definitionRepo.put({
          ...def,
          defaultInstanceId: newInstanceId,
          updatedAt: tsGen(),
        });
      }
    },
  );

  return true;
}

/**
 * When the current default instance is archived or disabled, elects a new default
 * from remaining active instances. Uses most recently used, then most recently created.
 * Returns the new default instance ID, or null if no candidates remain.
 */
export async function electNewDefaultInstance(
  deps: OrchestrationHelperDeps,
  skillDefinitionId: UUIDv7,
  tsGen: () => IsoDateString,
): Promise<UUIDv7 | null> {
  const instances = await deps.instanceRepo.getByDefinitionId(skillDefinitionId);
  const candidates = instances.filter(
    (i) => i.status !== 'archived' && i.status !== 'disabled' && !i.isDefault,
  );

  if (candidates.length === 0) {
    // No candidates — clear definition's default
    await deps.transactionRunner.run(
      ['skillInstances', 'skillDefinitions'],
      'rw',
      async () => {
        const def = await deps.definitionRepo.get(skillDefinitionId);
        if (def) {
          await deps.definitionRepo.put({
            ...def,
            defaultInstanceId: null,
            updatedAt: tsGen(),
          });
        }
      },
    );
    return null;
  }

  // Pick by most recently used, then most recently created
  const sorted = [...candidates].sort((a, b) => {
    if (a.lastUsedAt && b.lastUsedAt) return b.lastUsedAt.localeCompare(a.lastUsedAt);
    if (a.lastUsedAt) return -1;
    if (b.lastUsedAt) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const winner = sorted[0];

  await deps.transactionRunner.run(
    ['skillInstances', 'skillDefinitions'],
    'rw',
    async () => {
      const now = tsGen();

      await deps.instanceRepo.put({
        ...winner,
        isDefault: true,
        updatedAt: now,
      });

      const def = await deps.definitionRepo.get(skillDefinitionId);
      if (def) {
        await deps.definitionRepo.put({
          ...def,
          defaultInstanceId: winner.id,
          updatedAt: now,
        });
      }
    },
  );

  return winner.id;
}

export interface CopyBindingsDeps extends OrchestrationHelperDeps {
  secretBindingRepo: SecretBindingRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  // transactionRunner is inherited from OrchestrationHelperDeps
}

/**
 * Copies compatible secret bindings from a source instance to a target instance.
 * Only preserves bindings whose requirementKey exists in the target version's requirements
 * and whose secretKind matches between source and target requirements.
 */
export async function copyCompatibleBindings(
  deps: CopyBindingsDeps,
  sourceInstanceId: UUIDv7,
  targetInstanceId: UUIDv7,
  sourceVersionRequirements: SecretRequirementDefinition[],
  targetVersionRequirements: SecretRequirementDefinition[],
): Promise<SecretBinding[]> {
  const sourceBindings = await deps.secretBindingRepo.getByInstanceId(sourceInstanceId);
  const targetInstance = await deps.instanceRepo.get(targetInstanceId);
  if (!targetInstance) {
    throw new MissingSkillDefinitionError(targetInstanceId, 'instance');
  }

  const targetReqMap = new Map(targetVersionRequirements.map((r) => [r.key, r]));
  const sourceReqMap = new Map(sourceVersionRequirements.map((r) => [r.key, r]));
  const copied: SecretBinding[] = [];

  await deps.transactionRunner.run(
    ['secretBindings'],
    'rw',
    async () => {
      const now = deps.tsGen();

      for (const binding of sourceBindings) {
        if (binding.status !== 'active') continue;

        const targetReq = targetReqMap.get(binding.requirementKey);
        if (!targetReq) continue;

        // Skip if source and target requirements have different secretKind
        const sourceReq = sourceReqMap.get(binding.requirementKey);
        if (sourceReq && sourceReq.secretKind !== targetReq.secretKind) continue;

        const newBinding: SecretBinding = {
          id: deps.idGen(),
          workspaceId: targetInstance.workspaceId,
          skillInstanceId: targetInstanceId,
          requirementKey: binding.requirementKey,
          vaultSecretRef: binding.vaultSecretRef,
          status: 'active',
          lastValidatedAt: now,
          metadata: {},
          createdAt: now,
          updatedAt: now,
        };
        await deps.secretBindingRepo.put(newBinding);
        copied.push(newBinding);
      }
    },
  );

  return copied;
}
