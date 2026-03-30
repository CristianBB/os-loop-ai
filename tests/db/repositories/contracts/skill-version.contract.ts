import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeId, ts } from '../../db-test-helpers';
import { makeVer } from './entity-factories';
import type { SkillVersionRepository } from '@/lib/db/repositories/interfaces';

export function skillVersionRepositoryContract(
  setup: () => { repo: SkillVersionRepository; cleanup: () => Promise<void> },
): void {
  describe('SkillVersionRepository contract', () => {
    let repo: SkillVersionRepository;
    let cleanup: () => Promise<void>;

    beforeEach(() => {
      ({ repo, cleanup } = setup());
    });

    afterEach(async () => {
      await cleanup();
    });

    it('put and get round-trips correctly', async () => {
      const ver = makeVer({ id: makeId(1) });
      await repo.put(ver);
      const result = await repo.get(ver.id);
      expect(result).toBeDefined();
      expect(result!.version).toBe('1.0.0');
    });

    it('getByDefinitionId returns matching versions', async () => {
      const defId = makeId(100);
      await repo.bulkPut([
        makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0' }),
        makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0' }),
        makeVer({ id: makeId(3), skillDefinitionId: makeId(200), version: '1.0.0' }),
      ]);
      const results = await repo.getByDefinitionId(defId);
      expect(results).toHaveLength(2);
    });

    it('getByVersion returns the exact match', async () => {
      const defId = makeId(100);
      await repo.bulkPut([
        makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0' }),
        makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0' }),
      ]);
      const result = await repo.getByVersion('default', defId, '1.0.0');
      expect(result).toBeDefined();
      expect(result!.id).toBe(makeId(1));
    });

    it('getByVersion returns undefined when not found', async () => {
      const result = await repo.getByVersion('default', makeId(100), '9.9.9');
      expect(result).toBeUndefined();
    });

    it('getByVersion scopes lookup to workspaceId', async () => {
      const defId = makeId(100);
      await repo.put(
        makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0', workspaceId: 'ws-a' }),
      );
      const result = await repo.getByVersion('ws-b', defId, '1.0.0');
      expect(result).toBeUndefined();
    });

    it('getLatestByDefinitionId returns the highest semver', async () => {
      const defId = makeId(100);
      await repo.bulkPut([
        makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0' }),
        makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0' }),
        makeVer({ id: makeId(3), skillDefinitionId: defId, version: '1.5.0' }),
      ]);
      const result = await repo.getLatestByDefinitionId(defId);
      expect(result).toBeDefined();
      expect(result!.version).toBe('2.0.0');
    });

    it('getLatestByDefinitionId returns undefined when no versions exist', async () => {
      const result = await repo.getLatestByDefinitionId(makeId(999));
      expect(result).toBeUndefined();
    });

    it('listBySkillDefinition scopes to workspace and definition', async () => {
      const defId = makeId(100);
      await repo.bulkPut([
        makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0', workspaceId: 'ws-1' }),
        makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0', workspaceId: 'ws-1' }),
        makeVer({ id: makeId(3), skillDefinitionId: defId, version: '1.0.0', workspaceId: 'ws-2' }),
        makeVer({ id: makeId(4), skillDefinitionId: makeId(200), version: '1.0.0', workspaceId: 'ws-1' }),
      ]);
      const results = await repo.listBySkillDefinition('ws-1', defId);
      expect(results).toHaveLength(2);
      expect(results.every((v) => v.workspaceId === 'ws-1' && v.skillDefinitionId === defId)).toBe(true);
    });

    it('updateStatus changes status and updates updatedAt', async () => {
      const ver = makeVer({ id: makeId(1), status: 'draft' });
      await repo.put(ver);
      await repo.updateStatus('default', ver.id, 'ready');
      const result = await repo.get(ver.id);
      expect(result!.status).toBe('ready');
      expect(result!.updatedAt).not.toBe(ts);
    });

    it('updateStatus is a no-op when workspaceId does not match', async () => {
      const ver = makeVer({ id: makeId(1), status: 'draft', workspaceId: 'ws-a' });
      await repo.put(ver);
      await repo.updateStatus('ws-b', ver.id, 'ready');
      const result = await repo.get(ver.id);
      expect(result!.status).toBe('draft');
    });
  });
}
