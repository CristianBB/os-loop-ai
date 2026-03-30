import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillInstance, SkillInstanceStatus } from '@/types/skill-instance';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SecretBinding, SecretRequirementDefinition } from '@/types/secret-binding';
import type { VersionCompatibilityResult } from '@/types/skill-compatibility';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  TransactionRunner,
} from '@/lib/db/repositories/interfaces';
import { checkVersionCompatibility } from './skill-version-compatibility';
import { MissingSkillDefinitionError, DuplicateInstanceKeyError } from './skill-errors';

export interface SkillInstanceServiceDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

export interface CreateSkillInstanceInput {
  skillDefinitionId: UUIDv7;
  selectedVersionId: UUIDv7;
  instanceKey: string;
  displayName: string;
  purpose?: string | null;
  configValues?: Record<string, unknown>;
  isDefault?: boolean;
  workspaceId?: string;
}

export interface UpdateInstanceConfigInput {
  instanceId: UUIDv7;
  configValues: Record<string, unknown>;
  secretBindings?: Array<{
    requirementKey: string;
    vaultSecretRef: string;
  }>;
}

export interface ListSkillInstancesFilter {
  skillDefinitionId?: UUIDv7;
  status?: SkillInstanceStatus;
  workspaceId?: string;
}

/**
 * Creates a new instance for an existing SkillDefinition.
 * This is the sanctioned way to have multiple configured copies of the same logical skill.
 */
export async function createSkillInstance(
  deps: SkillInstanceServiceDeps,
  input: CreateSkillInstanceInput,
): Promise<SkillInstance> {
  const workspaceId = input.workspaceId ?? 'default';

  const def = await deps.definitionRepo.get(input.skillDefinitionId);
  if (!def) {
    throw new MissingSkillDefinitionError(input.skillDefinitionId);
  }

  const ver = await deps.versionRepo.get(input.selectedVersionId);
  if (!ver) {
    throw new MissingSkillDefinitionError(input.selectedVersionId, 'version');
  }

  // Enforce unique instanceKey
  const existingInst = await deps.instanceRepo.getByInstanceKey(workspaceId, input.instanceKey);
  if (existingInst) {
    throw new DuplicateInstanceKeyError(input.instanceKey, workspaceId);
  }

  // Auto-default: if this is the first instance for the definition and isDefault was not explicitly false
  let shouldBeDefault = input.isDefault ?? false;
  if (input.isDefault === undefined) {
    const existingInstances = await deps.instanceRepo.getByDefinitionId(input.skillDefinitionId);
    if (existingInstances.length === 0) {
      shouldBeDefault = true;
    }
  }

  const now = deps.tsGen();
  const instance: SkillInstance = {
    id: deps.idGen(),
    workspaceId,
    skillDefinitionId: input.skillDefinitionId,
    selectedVersionId: input.selectedVersionId,
    instanceKey: input.instanceKey,
    displayName: input.displayName,
    purpose: input.purpose ?? null,
    status: 'configuring',
    isDefault: shouldBeDefault,
    configValues: input.configValues ?? {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };

  await deps.transactionRunner.run(
    ['skillInstances', 'skillDefinitions'],
    'rw',
    async () => {
      await deps.instanceRepo.put(instance);

      // If setting as default, clear other defaults for this definition
      if (instance.isDefault) {
        await clearOtherDefaults(deps, input.skillDefinitionId, instance.id);
        // Update definition's defaultInstanceId
        const updatedDef: SkillDefinition = {
          ...def,
          defaultInstanceId: instance.id,
          updatedAt: now,
        };
        await deps.definitionRepo.put(updatedDef);
      }
    },
  );

  return instance;
}

/**
 * Updates configValues and secret bindings for a specific instance.
 */
export async function updateSkillInstanceConfiguration(
  deps: SkillInstanceServiceDeps,
  input: UpdateInstanceConfigInput,
): Promise<SkillInstance> {
  const instance = await deps.instanceRepo.get(input.instanceId);
  if (!instance) {
    throw new MissingSkillDefinitionError(input.instanceId, 'instance');
  }

  const now = deps.tsGen();

  let updated!: SkillInstance;

  await deps.transactionRunner.run(
    ['skillInstances', 'secretBindings'],
    'rw',
    async () => {
      // Update secret bindings if provided
      if (input.secretBindings) {
        for (const binding of input.secretBindings) {
          const existing = await deps.secretBindingRepo.getByRequirementKey(input.instanceId, binding.requirementKey);
          if (existing) {
            await deps.secretBindingRepo.put({
              ...existing,
              vaultSecretRef: binding.vaultSecretRef,
              status: 'active',
              lastValidatedAt: now,
              updatedAt: now,
            });
          } else {
            const newBinding: SecretBinding = {
              id: deps.idGen(),
              workspaceId: instance.workspaceId,
              skillInstanceId: input.instanceId,
              requirementKey: binding.requirementKey,
              vaultSecretRef: binding.vaultSecretRef,
              status: 'active',
              lastValidatedAt: now,
              metadata: {},
              createdAt: now,
              updatedAt: now,
            };
            await deps.secretBindingRepo.put(newBinding);
          }
        }
      }

      updated = {
        ...instance,
        configValues: input.configValues,
        updatedAt: now,
      };

      await deps.instanceRepo.put(updated);
    },
  );

  return updated;
}

/**
 * Changes selectedVersionId for a specific instance and runs compatibility/reconfiguration logic.
 */
export async function switchSkillInstanceVersion(
  deps: SkillInstanceServiceDeps,
  instanceId: UUIDv7,
  newVersionId: UUIDv7,
): Promise<{ instance: SkillInstance; compatibility: VersionCompatibilityResult }> {
  const instance = await deps.instanceRepo.get(instanceId);
  if (!instance) {
    throw new MissingSkillDefinitionError(instanceId, 'instance');
  }

  const oldVersion = await deps.versionRepo.get(instance.selectedVersionId);
  const newVersion = await deps.versionRepo.get(newVersionId);
  if (!newVersion) {
    throw new MissingSkillDefinitionError(newVersionId, 'version');
  }

  // Get existing binding keys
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

  let updated!: SkillInstance;

  await deps.transactionRunner.run(
    ['skillInstances', 'secretBindings'],
    'rw',
    async () => {
      // Invalidate bindings that changed incompatibly
      for (const key of compatibility.invalidatedBindings) {
        const binding = existingBindings.find((b) => b.requirementKey === key);
        if (binding) {
          await deps.secretBindingRepo.put({
            ...binding,
            status: 'invalid',
            updatedAt: deps.tsGen(),
          });
        }
      }

      const now = deps.tsGen();
      updated = {
        ...instance,
        selectedVersionId: newVersionId,
        status: compatibility.resultingInstanceStatus,
        updatedAt: now,
      };

      await deps.instanceRepo.put(updated);
    },
  );

  return { instance: updated, compatibility };
}

/**
 * Validates that instance config + secret bindings satisfy the selected version requirements.
 */
export async function validateSkillInstance(
  deps: SkillInstanceServiceDeps,
  instanceId: UUIDv7,
): Promise<{ valid: boolean; missingRequirements: string[]; invalidBindings: string[] }> {
  const instance = await deps.instanceRepo.get(instanceId);
  if (!instance) {
    throw new MissingSkillDefinitionError(instanceId, 'instance');
  }

  const version = await deps.versionRepo.get(instance.selectedVersionId);
  if (!version) {
    throw new MissingSkillDefinitionError(instance.selectedVersionId, 'version');
  }

  const bindings = await deps.secretBindingRepo.getByInstanceId(instanceId);
  const bindingMap = new Map(bindings.map((b) => [b.requirementKey, b]));

  const missingRequirements: string[] = [];
  const invalidBindings: string[] = [];

  for (const req of version.secretRequirements) {
    const binding = bindingMap.get(req.key);
    if (!binding) {
      if (req.required) {
        missingRequirements.push(req.key);
      }
    } else if (binding.status !== 'active') {
      invalidBindings.push(req.key);
    }
  }

  const valid = missingRequirements.length === 0 && invalidBindings.length === 0;

  // Update instance validation timestamp and status
  const now = deps.tsGen();
  const updatedStatus: SkillInstanceStatus = valid
    ? 'ready'
    : 'needs_reconfiguration';

  const updatedInstance: SkillInstance = {
    ...instance,
    status: updatedStatus,
    lastValidationAt: now,
    updatedAt: now,
  };
  await deps.instanceRepo.put(updatedInstance);

  return { valid, missingRequirements, invalidBindings };
}

/**
 * Returns instances for one skill family or workspace-scoped depending on filters.
 */
export async function listSkillInstances(
  deps: SkillInstanceServiceDeps,
  filters?: ListSkillInstancesFilter,
): Promise<SkillInstance[]> {
  if (filters?.skillDefinitionId) {
    return deps.instanceRepo.getByDefinitionId(filters.skillDefinitionId);
  }
  if (filters?.status) {
    return deps.instanceRepo.getByStatus(filters.status);
  }
  return deps.instanceRepo.getAll();
}

/**
 * Sets the default instance for a skill definition.
 * Ensures at most one active default instance per definition.
 */
export async function setDefaultInstance(
  deps: SkillInstanceServiceDeps,
  instanceId: UUIDv7,
): Promise<SkillInstance> {
  const instance = await deps.instanceRepo.get(instanceId);
  if (!instance) {
    throw new MissingSkillDefinitionError(instanceId, 'instance');
  }

  let updated!: SkillInstance;

  await deps.transactionRunner.run(
    ['skillInstances', 'skillDefinitions'],
    'rw',
    async () => {
      await clearOtherDefaults(deps, instance.skillDefinitionId, instanceId);

      const now = deps.tsGen();
      updated = {
        ...instance,
        isDefault: true,
        updatedAt: now,
      };
      await deps.instanceRepo.put(updated);

      // Update definition
      const def = await deps.definitionRepo.get(instance.skillDefinitionId);
      if (def) {
        await deps.definitionRepo.put({
          ...def,
          defaultInstanceId: instanceId,
          updatedAt: now,
        });
      }
    },
  );

  return updated;
}

async function clearOtherDefaults(
  deps: SkillInstanceServiceDeps,
  definitionId: UUIDv7,
  keepInstanceId: UUIDv7,
): Promise<void> {
  const instances = await deps.instanceRepo.getByDefinitionId(definitionId);
  for (const inst of instances) {
    if (inst.id !== keepInstanceId && inst.isDefault) {
      await deps.instanceRepo.put({
        ...inst,
        isDefault: false,
        updatedAt: deps.tsGen(),
      });
    }
  }
}
