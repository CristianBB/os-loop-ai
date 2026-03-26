import type { UUIDv7 } from '@/types';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
} from '@/lib/db/repositories/interfaces';

export type SkillMutationIntent =
  | 'create_or_update'
  | 'evolve_skill'
  | 'configure_instance'
  | 'add_instance'
  | 'switch_version';

export interface SkillMutationRequest {
  workspaceId: string;
  slug: string;
  instanceKey?: string;
  intent: SkillMutationIntent;
}

export type SkillMutationOperation =
  | { operation: 'CREATE_DEFINITION'; slug: string }
  | { operation: 'CREATE_VERSION'; definitionId: UUIDv7; currentLatestVersionId: UUIDv7 | null }
  | { operation: 'CREATE_INSTANCE'; definitionId: UUIDv7; latestVersionId: UUIDv7 | null }
  | { operation: 'UPDATE_INSTANCE_CONFIGURATION'; definitionId: UUIDv7; instanceId: UUIDv7 }
  | { operation: 'SWITCH_INSTANCE_VERSION'; definitionId: UUIDv7; instanceId: UUIDv7; currentVersionId: UUIDv7 };

export interface MutationClassifierDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
}

/**
 * Classifies an agent's skill mutation request into exactly one operation.
 *
 * Hard rule: if the slug already exists, this function NEVER returns CREATE_DEFINITION.
 */
export async function decideSkillMutationOperation(
  deps: MutationClassifierDeps,
  request: SkillMutationRequest,
): Promise<SkillMutationOperation> {
  const existing = await deps.definitionRepo.getBySlug(request.workspaceId, request.slug);

  // No definition with this slug → always CREATE_DEFINITION
  if (!existing) {
    return { operation: 'CREATE_DEFINITION', slug: request.slug };
  }

  // --- Definition exists: never CREATE_DEFINITION from here on ---

  // Intent: add a new instance of the family
  if (request.intent === 'add_instance') {
    return {
      operation: 'CREATE_INSTANCE',
      definitionId: existing.id,
      latestVersionId: existing.latestVersionId,
    };
  }

  // Intent: switch an instance to a different version
  if (request.intent === 'switch_version') {
    const instance = await resolveTargetInstance(deps, existing.id, request.workspaceId, request.instanceKey, existing.defaultInstanceId);
    if (instance) {
      return {
        operation: 'SWITCH_INSTANCE_VERSION',
        definitionId: existing.id,
        instanceId: instance.id,
        currentVersionId: instance.selectedVersionId,
      };
    }
    // If no instance resolved, fall through to CREATE_INSTANCE
    return {
      operation: 'CREATE_INSTANCE',
      definitionId: existing.id,
      latestVersionId: existing.latestVersionId,
    };
  }

  // Intent: configure an existing instance
  if (request.intent === 'configure_instance') {
    const instance = await resolveTargetInstance(deps, existing.id, request.workspaceId, request.instanceKey, existing.defaultInstanceId);
    if (instance) {
      return {
        operation: 'UPDATE_INSTANCE_CONFIGURATION',
        definitionId: existing.id,
        instanceId: instance.id,
      };
    }
    // No instance found → fall through to CREATE_INSTANCE
    return {
      operation: 'CREATE_INSTANCE',
      definitionId: existing.id,
      latestVersionId: existing.latestVersionId,
    };
  }

  // Intent: evolve_skill or create_or_update → CREATE_VERSION (evolve the family)
  return {
    operation: 'CREATE_VERSION',
    definitionId: existing.id,
    currentLatestVersionId: existing.latestVersionId,
  };
}

/**
 * Resolves the target instance for configuration or version switching.
 * Priority: explicit instanceKey > default instance > single active instance.
 */
async function resolveTargetInstance(
  deps: MutationClassifierDeps,
  definitionId: UUIDv7,
  workspaceId: string,
  instanceKey: string | undefined,
  defaultInstanceId: UUIDv7 | null,
) {
  // By explicit instanceKey
  if (instanceKey) {
    const inst = await deps.instanceRepo.getByInstanceKey(workspaceId, instanceKey);
    if (inst && inst.skillDefinitionId === definitionId) {
      return inst;
    }
  }

  // By default instance
  if (defaultInstanceId) {
    const inst = await deps.instanceRepo.get(defaultInstanceId);
    if (inst && inst.status !== 'archived') {
      return inst;
    }
  }

  // Single active instance
  const instances = await deps.instanceRepo.getByDefinitionId(definitionId);
  const active = instances.filter((i) => i.status !== 'archived' && i.status !== 'disabled');
  if (active.length === 1) {
    return active[0];
  }

  return null;
}
