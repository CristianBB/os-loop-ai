import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeId } from '../../db-test-helpers';
import { makeBinding } from './entity-factories';
import type { SecretBindingRepository } from '@/lib/db/repositories/interfaces';

export function secretBindingRepositoryContract(
  setup: () => { repo: SecretBindingRepository; cleanup: () => Promise<void> },
): void {
  describe('SecretBindingRepository contract', () => {
    let repo: SecretBindingRepository;
    let cleanup: () => Promise<void>;

    beforeEach(() => {
      ({ repo, cleanup } = setup());
    });

    afterEach(async () => {
      await cleanup();
    });

    it('put and get round-trips correctly', async () => {
      const binding = makeBinding({ id: makeId(1), requirementKey: 'api-token' });
      await repo.put(binding);
      const result = await repo.get(binding.id);
      expect(result).toBeDefined();
      expect(result!.requirementKey).toBe('api-token');
    });

    it('getByInstanceId returns all bindings for the instance', async () => {
      const instId = makeId(100);
      await repo.bulkPut([
        makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'token-1' }),
        makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'token-2' }),
        makeBinding({ id: makeId(3), skillInstanceId: makeId(200), requirementKey: 'token-3' }),
      ]);
      const results = await repo.getByInstanceId(instId);
      expect(results).toHaveLength(2);
    });

    it('getByRequirementKey returns the matching binding', async () => {
      const instId = makeId(100);
      await repo.put(makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'my-key' }));
      const result = await repo.getByRequirementKey(instId, 'my-key');
      expect(result).toBeDefined();
      expect(result!.requirementKey).toBe('my-key');
    });

    it('getByRequirementKey returns undefined when key does not match', async () => {
      const instId = makeId(100);
      await repo.put(makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'existing' }));
      const result = await repo.getByRequirementKey(instId, 'nonexistent');
      expect(result).toBeUndefined();
    });

    it('listBySkillInstance returns bindings scoped to workspace and instance', async () => {
      const instId = makeId(100);
      await repo.bulkPut([
        makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'a', workspaceId: 'ws-1' }),
        makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'b', workspaceId: 'ws-1' }),
        makeBinding({ id: makeId(3), skillInstanceId: instId, requirementKey: 'c', workspaceId: 'ws-2' }),
        makeBinding({ id: makeId(4), skillInstanceId: makeId(200), requirementKey: 'd', workspaceId: 'ws-1' }),
      ]);
      const results = await repo.listBySkillInstance('ws-1', instId);
      expect(results).toHaveLength(2);
      expect(results.every((b) => b.workspaceId === 'ws-1' && b.skillInstanceId === instId)).toBe(true);
    });

    it('instance isolation: bindings for instance A invisible when querying instance B', async () => {
      const instA = makeId(100);
      const instB = makeId(200);
      await repo.bulkPut([
        makeBinding({ id: makeId(1), skillInstanceId: instA, requirementKey: 'shared-key' }),
        makeBinding({ id: makeId(2), skillInstanceId: instB, requirementKey: 'shared-key' }),
      ]);
      const resultsA = await repo.getByInstanceId(instA);
      const resultsB = await repo.getByInstanceId(instB);
      expect(resultsA).toHaveLength(1);
      expect(resultsB).toHaveLength(1);
      expect(resultsA[0].skillInstanceId).toBe(instA);
      expect(resultsB[0].skillInstanceId).toBe(instB);
    });

    it('upsert overwrites an existing binding with the same id', async () => {
      const binding = makeBinding({ id: makeId(1), vaultSecretRef: 'secret-original' });
      await repo.put(binding);
      await repo.upsert({ ...binding, vaultSecretRef: 'secret-updated' });
      const result = await repo.get(binding.id);
      expect(result!.vaultSecretRef).toBe('secret-updated');
    });

    it('deleteByRequirementKey removes the matching binding', async () => {
      const instId = makeId(100);
      await repo.bulkPut([
        makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'token-1' }),
        makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'token-2' }),
      ]);
      await repo.deleteByRequirementKey('default', instId, 'token-1');
      expect(await repo.get(makeId(1))).toBeUndefined();
      expect(await repo.get(makeId(2))).toBeDefined();
    });

    it('deleteByRequirementKey is scoped to workspaceId', async () => {
      const instId = makeId(100);
      await repo.put(
        makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'token', workspaceId: 'ws-a' }),
      );
      await repo.deleteByRequirementKey('ws-b', instId, 'token');
      expect(await repo.get(makeId(1))).toBeDefined();
    });

    it('deleteBySkillInstance removes all bindings for the instance', async () => {
      const instId = makeId(100);
      await repo.bulkPut([
        makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'token-1' }),
        makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'token-2' }),
        makeBinding({ id: makeId(3), skillInstanceId: makeId(200), requirementKey: 'token-3' }),
      ]);
      await repo.deleteBySkillInstance('default', instId);
      expect(await repo.get(makeId(1))).toBeUndefined();
      expect(await repo.get(makeId(2))).toBeUndefined();
      expect(await repo.get(makeId(3))).toBeDefined();
    });

    it('deleteBySkillInstance is scoped to workspaceId', async () => {
      const instId = makeId(100);
      await repo.put(
        makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'token', workspaceId: 'ws-a' }),
      );
      await repo.deleteBySkillInstance('ws-b', instId);
      expect(await repo.get(makeId(1))).toBeDefined();
    });
  });
}
