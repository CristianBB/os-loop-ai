import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillNormalizationAuditRecord } from '@/types/skill-read-models';
import type {
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  SkillNormalizationAuditRepository,
  TransactionRunner,
} from '@/lib/db/repositories/interfaces';

export interface SkillNormalizationDeps {
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
  normalizationAuditRepo: SkillNormalizationAuditRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

export interface NormalizationResult {
  duplicateGroupsFound: number;
  auditRecords: SkillNormalizationAuditRecord[];
}

/**
 * Migration/repair operation for corrupted existing data with duplicate same-slug definitions.
 *
 * 1. Detects same-slug duplicates within the same workspace
 * 2. Selects a canonical SkillDefinition (the one with the most versions, then most recent)
 * 3. Reattaches versions and instances from duplicates to canonical
 * 4. Archives superseded duplicate definition rows
 * 5. Returns audit records
 */
export async function normalizeDuplicateSkillDefinitions(
  deps: SkillNormalizationDeps,
  workspaceId: string,
): Promise<NormalizationResult> {
  const allDefs = await deps.definitionRepo.getAll();
  const workspaceDefs = allDefs.filter((d) => d.workspaceId === workspaceId);

  // Group by slug
  const groups = new Map<string, SkillDefinition[]>();
  for (const def of workspaceDefs) {
    const key = def.slug.toLowerCase();
    const group = groups.get(key) ?? [];
    group.push(def);
    groups.set(key, group);
  }

  // Filter to only groups with duplicates
  const duplicateGroups = [...groups.entries()].filter(([, defs]) => defs.length > 1);

  if (duplicateGroups.length === 0) {
    return { duplicateGroupsFound: 0, auditRecords: [] };
  }

  const now = deps.tsGen();
  const auditRecords: SkillNormalizationAuditRecord[] = [];

  // Pre-compute version counts outside the transaction (reads only)
  const groupData: Array<{
    canonical: SkillDefinition;
    duplicates: SkillDefinition[];
  }> = [];

  for (const [, defs] of duplicateGroups) {
    const defsWithVersionCounts = await Promise.all(
      defs.map(async (d) => ({
        def: d,
        versionCount: (await deps.versionRepo.getByDefinitionId(d.id)).length,
      })),
    );

    defsWithVersionCounts.sort((a, b) => {
      if (a.versionCount !== b.versionCount) return b.versionCount - a.versionCount;
      return b.def.updatedAt.localeCompare(a.def.updatedAt);
    });

    groupData.push({
      canonical: defsWithVersionCounts[0].def,
      duplicates: defsWithVersionCounts.slice(1).map((d) => d.def),
    });
  }

  await deps.transactionRunner.run(
    ['skillDefinitions', 'skillVersions', 'skillInstances', 'skillNormalizationAudits'],
    'rw',
    async () => {
      for (const { canonical, duplicates } of groupData) {
        const duplicateSkillDefinitionIds: UUIDv7[] = [];
        const archivedSkillDefinitionIds: UUIDv7[] = [];
        const createdVersionIds: UUIDv7[] = [];
        const createdInstanceIds: UUIDv7[] = [];

        for (const dup of duplicates) {
          duplicateSkillDefinitionIds.push(dup.id);

          // Reattach versions
          const versions = await deps.versionRepo.getByDefinitionId(dup.id);
          for (const ver of versions) {
            await deps.versionRepo.put({
              ...ver,
              skillDefinitionId: canonical.id,
              updatedAt: now,
            });
          }

          // Reattach instances
          const instances = await deps.instanceRepo.getByDefinitionId(dup.id);
          for (const inst of instances) {
            await deps.instanceRepo.put({
              ...inst,
              skillDefinitionId: canonical.id,
              isDefault: false, // Only canonical's default remains
              updatedAt: now,
            });
          }

          // Archive the duplicate definition
          await deps.definitionRepo.put({
            ...dup,
            lifecycleStatus: 'archived',
            archivedAt: now,
            updatedAt: now,
            metadata: {
              ...dup.metadata,
              normalizedInto: canonical.id,
              normalizedAt: now,
            },
          });
          archivedSkillDefinitionIds.push(dup.id);
        }

        // Update canonical's latestVersionId
        const allVersions = await deps.versionRepo.getByDefinitionId(canonical.id);
        const latestVersion = allVersions.reduce<typeof allVersions[0] | undefined>((latest, v) => {
          if (!latest) return v;
          return v.updatedAt > latest.updatedAt ? v : latest;
        }, undefined);

        if (latestVersion) {
          await deps.definitionRepo.put({
            ...canonical,
            latestVersionId: latestVersion.id,
            updatedAt: now,
          });
        }

        const auditRecord: SkillNormalizationAuditRecord = {
          id: deps.idGen(),
          workspaceId,
          canonicalSkillDefinitionId: canonical.id,
          duplicateSkillDefinitionIds,
          createdVersionIds,
          createdInstanceIds,
          archivedSkillDefinitionIds,
          notes: `Merged ${duplicates.length} duplicate(s) of "${canonical.slug}" into canonical definition`,
          createdAt: now,
        };
        auditRecords.push(auditRecord);
        await deps.normalizationAuditRepo.put(auditRecord);
      }
    },
  );

  return {
    duplicateGroupsFound: duplicateGroups.length,
    auditRecords,
  };
}
