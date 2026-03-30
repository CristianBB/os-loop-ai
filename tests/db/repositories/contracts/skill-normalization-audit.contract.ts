import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeId } from '../../db-test-helpers';
import { makeAudit } from './entity-factories';
import type { SkillNormalizationAuditRepository } from '@/lib/db/repositories/interfaces';

export function skillNormalizationAuditRepositoryContract(
  setup: () => { repo: SkillNormalizationAuditRepository; cleanup: () => Promise<void> },
): void {
  describe('SkillNormalizationAuditRepository contract', () => {
    let repo: SkillNormalizationAuditRepository;
    let cleanup: () => Promise<void>;

    beforeEach(() => {
      ({ repo, cleanup } = setup());
    });

    afterEach(async () => {
      await cleanup();
    });

    it('put and get round-trips correctly', async () => {
      const audit = makeAudit({ id: makeId(1) });
      await repo.put(audit);
      const result = await repo.get(audit.id);
      expect(result).toBeDefined();
      expect(result!.id).toBe(audit.id);
      expect(result!.workspaceId).toBe('default');
    });

    it('listByWorkspace returns only records for the given workspace', async () => {
      await repo.bulkPut([
        makeAudit({ id: makeId(1), workspaceId: 'ws-1' }),
        makeAudit({ id: makeId(2), workspaceId: 'ws-1' }),
        makeAudit({ id: makeId(3), workspaceId: 'ws-2' }),
      ]);
      const results = await repo.listByWorkspace('ws-1');
      expect(results).toHaveLength(2);
      expect(results.every((r) => r.workspaceId === 'ws-1')).toBe(true);
    });

    it('listByWorkspace returns empty array when workspace has no records', async () => {
      await repo.put(makeAudit({ id: makeId(1), workspaceId: 'ws-1' }));
      const results = await repo.listByWorkspace('ws-empty');
      expect(results).toHaveLength(0);
    });

    it('listByCanonicalDefinitionId returns records for the given canonical definition', async () => {
      const canonicalId = makeId(100);
      const otherId = makeId(200);
      await repo.bulkPut([
        makeAudit({ id: makeId(1), canonicalSkillDefinitionId: canonicalId }),
        makeAudit({ id: makeId(2), canonicalSkillDefinitionId: canonicalId }),
        makeAudit({ id: makeId(3), canonicalSkillDefinitionId: otherId }),
      ]);
      const results = await repo.listByCanonicalDefinitionId(canonicalId);
      expect(results).toHaveLength(2);
      expect(results.every((r) => r.canonicalSkillDefinitionId === canonicalId)).toBe(true);
    });

    it('listByCanonicalDefinitionId returns empty array when no records match', async () => {
      const results = await repo.listByCanonicalDefinitionId(makeId(999));
      expect(results).toHaveLength(0);
    });

    it('stores and retrieves all audit record fields accurately', async () => {
      const canonicalId = makeId(100);
      const dup1 = makeId(101);
      const dup2 = makeId(102);
      const ver1 = makeId(201);
      const inst1 = makeId(301);
      const archived1 = makeId(401);

      const audit = makeAudit({
        id: makeId(1),
        canonicalSkillDefinitionId: canonicalId,
        duplicateSkillDefinitionIds: [dup1, dup2],
        createdVersionIds: [ver1],
        createdInstanceIds: [inst1],
        archivedSkillDefinitionIds: [archived1],
        notes: 'Merged 2 duplicates of "email-sender" into canonical',
      });

      await repo.put(audit);
      const result = await repo.get(audit.id);

      expect(result).toBeDefined();
      expect(result!.duplicateSkillDefinitionIds).toEqual([dup1, dup2]);
      expect(result!.createdVersionIds).toEqual([ver1]);
      expect(result!.createdInstanceIds).toEqual([inst1]);
      expect(result!.archivedSkillDefinitionIds).toEqual([archived1]);
      expect(result!.notes).toBe('Merged 2 duplicates of "email-sender" into canonical');
    });
  });
}
