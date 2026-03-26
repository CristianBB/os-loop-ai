import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeId, ts } from '../../db-test-helpers';
import { makeInst } from './entity-factories';
import type { SkillInstanceRepository } from '@/lib/db/repositories/interfaces';

export function skillInstanceRepositoryContract(
  setup: () => { repo: SkillInstanceRepository; cleanup: () => Promise<void> },
): void {
  describe('SkillInstanceRepository contract', () => {
    let repo: SkillInstanceRepository;
    let cleanup: () => Promise<void>;

    beforeEach(() => {
      ({ repo, cleanup } = setup());
    });

    afterEach(async () => {
      await cleanup();
    });

    it('put and get round-trips correctly', async () => {
      const inst = makeInst({ id: makeId(1), instanceKey: 'my-instance' });
      await repo.put(inst);
      const result = await repo.get(inst.id);
      expect(result).toBeDefined();
      expect(result!.instanceKey).toBe('my-instance');
    });

    it('getByInstanceKey returns the matching instance', async () => {
      await repo.put(makeInst({ id: makeId(1), instanceKey: 'email-personal' }));
      const result = await repo.getByInstanceKey('default', 'email-personal');
      expect(result).toBeDefined();
      expect(result!.instanceKey).toBe('email-personal');
    });

    it('getByInstanceKey returns undefined when not found', async () => {
      const result = await repo.getByInstanceKey('default', 'ghost');
      expect(result).toBeUndefined();
    });

    it('existsByInstanceKey returns true when key exists', async () => {
      await repo.put(makeInst({ id: makeId(1), instanceKey: 'present' }));
      expect(await repo.existsByInstanceKey('default', 'present')).toBe(true);
    });

    it('existsByInstanceKey returns false when key is absent', async () => {
      expect(await repo.existsByInstanceKey('default', 'absent')).toBe(false);
    });

    it('listBySkillDefinition returns instances scoped to workspace and definition', async () => {
      const defId = makeId(100);
      await repo.bulkPut([
        makeInst({ id: makeId(1), skillDefinitionId: defId, instanceKey: 'inst-1', workspaceId: 'ws-1' }),
        makeInst({ id: makeId(2), skillDefinitionId: defId, instanceKey: 'inst-2', workspaceId: 'ws-1', isDefault: false }),
        makeInst({ id: makeId(3), skillDefinitionId: defId, instanceKey: 'inst-3', workspaceId: 'ws-2' }),
        makeInst({ id: makeId(4), skillDefinitionId: makeId(200), instanceKey: 'inst-4', workspaceId: 'ws-1', isDefault: false }),
      ]);
      const results = await repo.listBySkillDefinition('ws-1', defId);
      expect(results).toHaveLength(2);
      expect(results.every((i) => i.workspaceId === 'ws-1' && i.skillDefinitionId === defId)).toBe(true);
    });

    it('listByWorkspace returns instances scoped to workspace', async () => {
      await repo.bulkPut([
        makeInst({ id: makeId(1), instanceKey: 'inst-a', workspaceId: 'ws-1' }),
        makeInst({ id: makeId(2), instanceKey: 'inst-b', workspaceId: 'ws-1', isDefault: false }),
        makeInst({ id: makeId(3), instanceKey: 'inst-c', workspaceId: 'ws-2' }),
      ]);
      const results = await repo.listByWorkspace('ws-1');
      expect(results).toHaveLength(2);
      expect(results.every((i) => i.workspaceId === 'ws-1')).toBe(true);
    });

    it('getDefaults returns only instances with isDefault true', async () => {
      await repo.bulkPut([
        makeInst({ id: makeId(1), instanceKey: 'def-a', isDefault: true }),
        makeInst({ id: makeId(2), instanceKey: 'def-b', isDefault: false }),
        makeInst({ id: makeId(3), instanceKey: 'def-c', isDefault: true, skillDefinitionId: makeId(200) }),
      ]);
      const results = await repo.getDefaults();
      expect(results).toHaveLength(2);
      expect(results.every((i) => i.isDefault === true)).toBe(true);
    });

    it('unsetDefaultForSkillDefinition clears isDefault for all matching instances', async () => {
      const defId = makeId(100);
      await repo.bulkPut([
        makeInst({ id: makeId(1), skillDefinitionId: defId, instanceKey: 'inst-1', isDefault: true }),
        makeInst({ id: makeId(2), skillDefinitionId: defId, instanceKey: 'inst-2', isDefault: true }),
        makeInst({ id: makeId(3), skillDefinitionId: makeId(200), instanceKey: 'inst-3', isDefault: true }),
      ]);
      await repo.unsetDefaultForSkillDefinition('default', defId);
      const inst1 = await repo.get(makeId(1));
      const inst2 = await repo.get(makeId(2));
      const inst3 = await repo.get(makeId(3));
      expect(inst1!.isDefault).toBe(false);
      expect(inst2!.isDefault).toBe(false);
      expect(inst3!.isDefault).toBe(true); // different definition — untouched
    });

    it('unsetDefaultForSkillDefinition scopes to workspaceId', async () => {
      const defId = makeId(100);
      await repo.put(
        makeInst({ id: makeId(1), skillDefinitionId: defId, instanceKey: 'inst-1', isDefault: true, workspaceId: 'ws-a' }),
      );
      await repo.unsetDefaultForSkillDefinition('ws-b', defId);
      const result = await repo.get(makeId(1));
      expect(result!.isDefault).toBe(true); // untouched
    });

    it('archive sets status to archived and stamps archivedAt and updatedAt', async () => {
      const inst = makeInst({ id: makeId(1), instanceKey: 'to-archive', status: 'ready' });
      await repo.put(inst);
      const archivedAt = '2025-06-01T00:00:00.000Z' as typeof ts;
      await repo.archive('default', inst.id, archivedAt);
      const result = await repo.get(inst.id);
      expect(result!.status).toBe('archived');
      expect(result!.archivedAt).toBe(archivedAt);
      expect(result!.updatedAt).toBe(archivedAt);
    });

    it('archive is a no-op when workspaceId does not match', async () => {
      const inst = makeInst({ id: makeId(1), instanceKey: 'inst', workspaceId: 'ws-a' });
      await repo.put(inst);
      await repo.archive('ws-b', inst.id, '2025-06-01T00:00:00.000Z' as typeof ts);
      const result = await repo.get(inst.id);
      expect(result!.status).toBe('ready');
    });
  });
}
