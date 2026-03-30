import type { UUIDv7, IsoDateString, SkillSourceType, SkillManifest } from '@/types';
import type { SkillDefinition, SkillDefinitionLifecycleStatus } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretRequirementDefinition } from '@/types/secret-binding';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  TransactionRunner,
} from '@/lib/db/repositories/interfaces';
import { computeCompatibilityHash } from './skill-version-compatibility';
import { DuplicateSkillSlugError, MissingSkillDefinitionError } from './skill-errors';

export interface SkillDefinitionServiceDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

export interface CreateSkillDefinitionInput {
  slug: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  tags?: string[];
  workspaceId?: string;
  initialVersion?: {
    version: string;
    manifest: SkillManifest;
    moduleSource: string;
    configSchema?: Record<string, unknown> | null;
    secretRequirements?: SecretRequirementDefinition[];
    runtimeDependencies?: string[];
    requiredTools?: string[];
    docs?: string | null;
    createdBy: 'user' | 'agent' | 'system';
  };
  createDefaultInstance?: boolean;
}

export interface ListSkillDefinitionsFilter {
  workspaceId?: string;
  sourceType?: SkillSourceType;
  lifecycleStatus?: SkillDefinitionLifecycleStatus;
}

/**
 * Creates a new SkillDefinition and optionally its initial version and instance.
 * Fails if slug already exists in workspace.
 */
export async function createSkillDefinition(
  deps: SkillDefinitionServiceDeps,
  input: CreateSkillDefinitionInput,
): Promise<{ definition: SkillDefinition; version?: SkillVersion; instance?: SkillInstance }> {
  const workspaceId = input.workspaceId ?? 'default';

  // Enforce unique slug
  const existing = await deps.definitionRepo.getBySlug(workspaceId, input.slug);
  if (existing) {
    throw new DuplicateSkillSlugError(input.slug, workspaceId, existing.id);
  }

  const now = deps.tsGen();
  const defId = deps.idGen();

  let version: SkillVersion | undefined;
  let instance: SkillInstance | undefined;
  let definition!: SkillDefinition;

  await deps.transactionRunner.run(
    ['skillDefinitions', 'skillVersions', 'skillInstances'],
    'rw',
    async () => {
      // Create initial version if provided
      if (input.initialVersion) {
        const iv = input.initialVersion;
        const secretReqs = iv.secretRequirements ?? [];

        version = {
          id: deps.idGen(),
          workspaceId,
          skillDefinitionId: defId,
          version: iv.version,
          status: 'draft',
          manifest: iv.manifest,
          moduleSource: iv.moduleSource,
          compiledModule: null,
          uiModuleSource: null,
          configSchema: iv.configSchema ?? null,
          secretRequirements: secretReqs,
          capabilitySummary: iv.manifest.capabilities ?? [],
          changelog: null,
          compatibilityHash: computeCompatibilityHash(secretReqs),
          runtimeDependencies: iv.runtimeDependencies ?? [],
          requiredTools: iv.requiredTools ?? [],
          docs: iv.docs ?? null,
          createdBy: iv.createdBy,
          metadata: {},
          createdAt: now,
          updatedAt: now,
        };
        await deps.versionRepo.put(version);
      }

      // Create default instance if requested
      if (input.createDefaultInstance && version) {
        instance = {
          id: deps.idGen(),
          workspaceId,
          skillDefinitionId: defId,
          selectedVersionId: version.id,
          instanceKey: input.slug,
          displayName: input.displayName,
          purpose: null,
          status: 'draft',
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
      }

      definition = {
        id: defId,
        workspaceId,
        slug: input.slug,
        displayName: input.displayName,
        description: input.description,
        sourceType: input.sourceType,
        lifecycleStatus: 'draft',
        latestVersionId: version?.id ?? null,
        defaultInstanceId: instance?.id ?? null,
        tags: input.tags ?? [],
        archivedAt: null,
        metadata: {},
        createdAt: now,
        updatedAt: now,
      };

      await deps.definitionRepo.put(definition);
    },
  );

  return { definition, version, instance };
}

/**
 * Returns one row per logical skill family, with optional filtering.
 */
export async function listSkillDefinitions(
  deps: SkillDefinitionServiceDeps,
  filters?: ListSkillDefinitionsFilter,
): Promise<SkillDefinition[]> {
  let results: SkillDefinition[];

  if (filters?.sourceType) {
    results = await deps.definitionRepo.getBySourceType(filters.sourceType);
  } else if (filters?.lifecycleStatus) {
    results = await deps.definitionRepo.getByLifecycleStatus(filters.lifecycleStatus);
  } else {
    results = await deps.definitionRepo.getAll();
  }

  if (filters?.workspaceId) {
    results = results.filter((d) => d.workspaceId === filters.workspaceId);
  }

  return results;
}

/**
 * Archives a skill definition.
 */
export async function archiveSkillDefinition(
  deps: SkillDefinitionServiceDeps,
  definitionId: UUIDv7,
): Promise<SkillDefinition> {
  const def = await deps.definitionRepo.get(definitionId);
  if (!def) {
    throw new MissingSkillDefinitionError(definitionId);
  }

  const now = deps.tsGen();
  const updated: SkillDefinition = {
    ...def,
    lifecycleStatus: 'archived',
    archivedAt: now,
    updatedAt: now,
  };

  await deps.definitionRepo.put(updated);
  return updated;
}
