import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type {
  SkillMutationCommand,
  VersionMigrationPlan,
} from '@/types/skill-commands';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  TransactionRunner,
} from '@/lib/db/repositories/interfaces';
import { createSkillDefinition } from './skill-definition-service';
import { createSkillVersion, publishSkillVersion } from './skill-version-service';
import {
  createSkillInstance,
  updateSkillInstanceConfiguration,
  switchSkillInstanceVersion,
} from './skill-instance-service';
import { checkVersionCompatibility } from './skill-version-compatibility';
import {
  resolveSkillDefinitionBySlug,
  resolveLatestPublishedVersion,
  ensureSingleDefaultInstance,
  copyCompatibleBindings,
} from './skill-orchestration-helpers';
import {
  AmbiguousSkillInstanceResolutionError,
  MissingSkillDefinitionError,
} from './skill-errors';

export interface SkillOrchestrationDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

// --- Agent-facing query result types ---

export interface SkillFamilySummary {
  skillDefinitionId: UUIDv7;
  slug: string;
  displayName: string;
  description: string;
  latestVersion: string | null;
  instanceCount: number;
  defaultInstanceId: UUIDv7 | null;
  lifecycleStatus: SkillDefinition['lifecycleStatus'];
  readinessSummary: 'ready' | 'needs_configuration' | 'no_instances' | 'no_versions';
}

export interface SkillInstanceForAgent {
  skillInstanceId: UUIDv7;
  skillDefinitionId: UUIDv7;
  instanceKey: string;
  displayName: string;
  purpose: string | null;
  selectedVersion: string | null;
  status: SkillInstance['status'];
  isDefault: boolean;
  missingRequirementsCount: number;
  lastUsedAt: IsoDateString | null;
}

export interface RunnableSkillResolution {
  definition: SkillDefinition;
  version: SkillVersion;
  instance: SkillInstance;
}

// --- Query APIs ---

/**
 * Returns one enriched row per SkillDefinition in the workspace.
 */
export async function listSkillFamiliesForAgent(
  deps: SkillOrchestrationDeps,
  workspaceId: string,
): Promise<SkillFamilySummary[]> {
  const definitions = await deps.definitionRepo.getAll();
  const workspaceDefs = definitions.filter((d) => d.workspaceId === workspaceId);

  const results: SkillFamilySummary[] = [];

  for (const def of workspaceDefs) {
    const instances = await deps.instanceRepo.getByDefinitionId(def.id);
    const activeInstances = instances.filter(
      (i) => i.status !== 'archived' && i.status !== 'disabled',
    );

    let latestVersionStr: string | null = null;
    if (def.latestVersionId) {
      const ver = await deps.versionRepo.get(def.latestVersionId);
      latestVersionStr = ver?.version ?? null;
    }

    let readinessSummary: SkillFamilySummary['readinessSummary'];
    if (!def.latestVersionId) {
      readinessSummary = 'no_versions';
    } else if (instances.length === 0) {
      readinessSummary = 'no_instances';
    } else if (activeInstances.some((i) => i.status === 'ready')) {
      readinessSummary = 'ready';
    } else {
      readinessSummary = 'needs_configuration';
    }

    results.push({
      skillDefinitionId: def.id,
      slug: def.slug,
      displayName: def.displayName,
      description: def.description,
      latestVersion: latestVersionStr,
      instanceCount: instances.length,
      defaultInstanceId: def.defaultInstanceId,
      lifecycleStatus: def.lifecycleStatus,
      readinessSummary,
    });
  }

  return results;
}

/**
 * Returns one row per SkillInstance for a given definition (by id or slug).
 */
export async function listSkillInstancesForAgent(
  deps: SkillOrchestrationDeps,
  workspaceId: string,
  definitionIdOrSlug: string,
): Promise<SkillInstanceForAgent[]> {
  // Try resolving as slug first, then as ID
  let definition: SkillDefinition | undefined;
  definition = await deps.definitionRepo.getBySlug(workspaceId, definitionIdOrSlug);
  if (!definition) {
    definition = await deps.definitionRepo.get(definitionIdOrSlug);
  }
  if (!definition) {
    throw new MissingSkillDefinitionError(definitionIdOrSlug);
  }

  const instances = await deps.instanceRepo.getByDefinitionId(definition.id);
  const results: SkillInstanceForAgent[] = [];

  for (const inst of instances) {
    let selectedVersionStr: string | null = null;
    if (inst.selectedVersionId) {
      const ver = await deps.versionRepo.get(inst.selectedVersionId);
      selectedVersionStr = ver?.version ?? null;
    }

    // Count missing required bindings
    let missingRequirementsCount = 0;
    if (inst.selectedVersionId) {
      const ver = await deps.versionRepo.get(inst.selectedVersionId);
      if (ver) {
        const bindings = await deps.secretBindingRepo.getByInstanceId(inst.id);
        const boundKeys = new Set(bindings.filter((b) => b.status === 'active').map((b) => b.requirementKey));
        for (const req of ver.secretRequirements) {
          if (req.required && !boundKeys.has(req.key)) {
            missingRequirementsCount++;
          }
        }
      }
    }

    results.push({
      skillInstanceId: inst.id,
      skillDefinitionId: inst.skillDefinitionId,
      instanceKey: inst.instanceKey,
      displayName: inst.displayName,
      purpose: inst.purpose,
      selectedVersion: selectedVersionStr,
      status: inst.status,
      isDefault: inst.isDefault,
      missingRequirementsCount,
      lastUsedAt: inst.lastUsedAt,
    });
  }

  return results;
}

/**
 * Resolves to exactly one runnable SkillInstance.
 * Throws AmbiguousSkillInstanceResolutionError if multiple candidates and no disambiguator.
 *
 * Resolution priority:
 * 1. By instanceId (exact)
 * 2. By slug + instanceKey
 * 3. By slug alone (default instance, or single active instance)
 */
export async function resolveRunnableSkillInstance(
  deps: SkillOrchestrationDeps,
  input: {
    workspaceId: string;
    instanceId?: UUIDv7;
    slug?: string;
    instanceKey?: string;
  },
): Promise<RunnableSkillResolution> {
  // 1. Direct instanceId lookup
  if (input.instanceId) {
    const instance = await deps.instanceRepo.get(input.instanceId);
    if (!instance) {
      throw new MissingSkillDefinitionError(input.instanceId, 'instance');
    }
    return buildResolution(deps, instance);
  }

  if (!input.slug) {
    throw new MissingSkillDefinitionError('no slug or instanceId provided');
  }

  const definition = await deps.definitionRepo.getBySlug(input.workspaceId, input.slug);
  if (!definition) {
    throw new MissingSkillDefinitionError(input.slug);
  }

  // 2. Slug + instanceKey
  if (input.instanceKey) {
    const instance = await deps.instanceRepo.getByInstanceKey(input.workspaceId, input.instanceKey);
    if (!instance || instance.skillDefinitionId !== definition.id) {
      throw new MissingSkillDefinitionError(input.instanceKey, 'instance');
    }
    return buildResolution(deps, instance);
  }

  // 3. Slug only — resolve via default or single active instance
  const instances = await deps.instanceRepo.getByDefinitionId(definition.id);
  const activeInstances = instances.filter(
    (i) => i.status !== 'archived' && i.status !== 'disabled',
  );

  if (activeInstances.length === 0) {
    throw new MissingSkillDefinitionError(input.slug, 'instance');
  }

  // Default instance
  if (definition.defaultInstanceId) {
    const defaultInst = activeInstances.find((i) => i.id === definition.defaultInstanceId);
    if (defaultInst) {
      return buildResolution(deps, defaultInst);
    }
  }

  // Single active instance
  if (activeInstances.length === 1) {
    return buildResolution(deps, activeInstances[0]);
  }

  // Multiple instances, no default — ambiguous
  throw new AmbiguousSkillInstanceResolutionError(
    input.slug,
    activeInstances.map((i) => ({ id: i.id, instanceKey: i.instanceKey })),
  );
}

async function buildResolution(
  deps: SkillOrchestrationDeps,
  instance: SkillInstance,
): Promise<RunnableSkillResolution> {
  const definition = await deps.definitionRepo.get(instance.skillDefinitionId);
  if (!definition) {
    throw new MissingSkillDefinitionError(instance.skillDefinitionId);
  }

  const version = await deps.versionRepo.get(instance.selectedVersionId);
  if (!version) {
    throw new MissingSkillDefinitionError(instance.selectedVersionId, 'version');
  }

  return { definition, version, instance };
}

// --- Mutation dispatch ---

export interface MutationResult {
  definitionId: UUIDv7;
  versionId?: UUIDv7;
  instanceId?: UUIDv7;
}

/**
 * Executes a classified mutation command by delegating to the appropriate domain service.
 * This is the single entry point for agent-initiated skill mutations.
 */
export async function executeSkillMutation(
  deps: SkillOrchestrationDeps,
  command: SkillMutationCommand,
): Promise<MutationResult> {
  switch (command.kind) {
    case 'CREATE_DEFINITION': {
      const result = await createSkillDefinition(
        {
          definitionRepo: deps.definitionRepo,
          versionRepo: deps.versionRepo,
          instanceRepo: deps.instanceRepo,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
          transactionRunner: deps.transactionRunner,
        },
        {
          slug: command.slug,
          displayName: command.displayName,
          description: command.description,
          sourceType: command.sourceType,
          workspaceId: command.workspaceId,
          initialVersion: command.initialVersion ? {
            version: command.initialVersion.version,
            manifest: command.initialVersion.manifest,
            moduleSource: command.initialVersion.moduleSource,
            configSchema: command.initialVersion.configSchema,
            secretRequirements: command.initialVersion.secretRequirements,
            createdBy: command.initialVersion.createdBy,
          } : undefined,
          createDefaultInstance: !!command.initialInstance,
        },
      );

      return {
        definitionId: result.definition.id,
        versionId: result.version?.id,
        instanceId: result.instance?.id,
      };
    }

    case 'CREATE_VERSION': {
      // Resolve definition by id or slug
      let definitionId = command.skillDefinitionId;
      if (!definitionId && command.slug) {
        const def = await resolveSkillDefinitionBySlug(
          { definitionRepo: deps.definitionRepo, versionRepo: deps.versionRepo, instanceRepo: deps.instanceRepo, transactionRunner: deps.transactionRunner },
          command.workspaceId,
          command.slug,
        );
        definitionId = def.id;
      }
      if (!definitionId) {
        throw new MissingSkillDefinitionError(command.slug ?? 'unknown');
      }

      const version = await createSkillVersion(
        {
          definitionRepo: deps.definitionRepo,
          versionRepo: deps.versionRepo,
          toolRegistry: { list: () => [], get: () => undefined } as any,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        },
        {
          skillDefinitionId: definitionId,
          version: command.version,
          manifest: command.manifest,
          moduleSource: command.moduleSource,
          configSchema: command.configSchema,
          secretRequirements: command.secretRequirements,
          changelog: command.changelog,
          createdBy: command.createdBy,
        },
      );

      return {
        definitionId,
        versionId: version.id,
      };
    }

    case 'CREATE_INSTANCE': {
      // Resolve reads outside the transaction — reads can fail fast before any writes
      let definitionId = command.skillDefinitionId;
      if (!definitionId && command.slug) {
        const def = await resolveSkillDefinitionBySlug(
          { definitionRepo: deps.definitionRepo, versionRepo: deps.versionRepo, instanceRepo: deps.instanceRepo, transactionRunner: deps.transactionRunner },
          command.workspaceId,
          command.slug,
        );
        definitionId = def.id;
      }
      if (!definitionId) {
        throw new MissingSkillDefinitionError(command.slug ?? 'unknown');
      }

      let versionId = command.selectedVersionId;
      if (!versionId) {
        const latest = await resolveLatestPublishedVersion(
          { definitionRepo: deps.definitionRepo, versionRepo: deps.versionRepo, instanceRepo: deps.instanceRepo, transactionRunner: deps.transactionRunner },
          definitionId,
        );
        versionId = latest.id;
      }

      const helperDeps = {
        definitionRepo: deps.definitionRepo,
        versionRepo: deps.versionRepo,
        instanceRepo: deps.instanceRepo,
        transactionRunner: deps.transactionRunner,
      };
      const instanceServiceDeps = {
        ...helperDeps,
        secretBindingRepo: deps.secretBindingRepo,
        idGen: deps.idGen,
        tsGen: deps.tsGen,
      };

      return deps.transactionRunner.run(
        ['skillDefinitions', 'skillVersions', 'skillInstances', 'secretBindings'],
        'rw',
        async () => {
          const instance = await createSkillInstance(
            instanceServiceDeps,
            {
              skillDefinitionId: definitionId!,
              selectedVersionId: versionId!,
              instanceKey: command.instanceKey,
              displayName: command.displayName,
              purpose: command.purpose,
              configValues: command.configValues,
              isDefault: command.isDefault,
              workspaceId: command.workspaceId,
            },
          );

          // Ensure default instance semantics
          const becameDefault = await ensureSingleDefaultInstance(
            helperDeps,
            definitionId!,
            instance.id,
            command.isDefault,
            deps.tsGen,
          );

          if (becameDefault) {
            await deps.instanceRepo.put({ ...instance, isDefault: true, updatedAt: deps.tsGen() });
          }

          // Copy bindings from another instance if requested
          if (command.copyBindingsFromInstanceId) {
            const targetVer = await deps.versionRepo.get(versionId!);
            if (targetVer) {
              const sourceInstance = await deps.instanceRepo.get(command.copyBindingsFromInstanceId as UUIDv7);
              const sourceVer = sourceInstance
                ? await deps.versionRepo.get(sourceInstance.selectedVersionId)
                : null;
              await copyCompatibleBindings(
                { ...helperDeps, secretBindingRepo: deps.secretBindingRepo, idGen: deps.idGen, tsGen: deps.tsGen },
                command.copyBindingsFromInstanceId as UUIDv7,
                instance.id,
                sourceVer?.secretRequirements ?? [],
                targetVer.secretRequirements,
              );
            }
          }

          return {
            definitionId: definitionId!,
            versionId: versionId!,
            instanceId: instance.id,
          };
        },
      );
    }

    case 'UPDATE_INSTANCE_CONFIGURATION': {
      const instance = await updateSkillInstanceConfiguration(
        {
          definitionRepo: deps.definitionRepo,
          versionRepo: deps.versionRepo,
          instanceRepo: deps.instanceRepo,
          secretBindingRepo: deps.secretBindingRepo,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
          transactionRunner: deps.transactionRunner,
        },
        {
          instanceId: command.skillInstanceId,
          configValues: command.configValuesPatch ?? {},
          secretBindings: command.secretBindingsPatch?.filter(
            (b): b is { requirementKey: string; vaultSecretRef: string } => b.vaultSecretRef !== null,
          ),
        },
      );

      return {
        definitionId: instance.skillDefinitionId,
        instanceId: instance.id,
      };
    }

    case 'SWITCH_INSTANCE_VERSION': {
      const { instance } = await switchSkillInstanceVersion(
        {
          definitionRepo: deps.definitionRepo,
          versionRepo: deps.versionRepo,
          instanceRepo: deps.instanceRepo,
          secretBindingRepo: deps.secretBindingRepo,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
          transactionRunner: deps.transactionRunner,
        },
        command.skillInstanceId,
        command.targetVersionId,
      );

      return {
        definitionId: instance.skillDefinitionId,
        versionId: command.targetVersionId,
        instanceId: instance.id,
      };
    }
  }
}

/**
 * Plans a version migration for an instance without executing it.
 */
export async function planVersionMigration(
  deps: SkillOrchestrationDeps,
  instanceId: UUIDv7,
  targetVersionId: UUIDv7,
): Promise<VersionMigrationPlan> {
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

  return {
    requirementKeyRemap: undefined,
    configKeyRemap: undefined,
    notes: compatibility.requiredUserAction
      ? `Migration requires user action: ${compatibility.missingRequirements.length} missing requirements, ${compatibility.invalidatedBindings.length} invalidated bindings`
      : null,
  };
}
