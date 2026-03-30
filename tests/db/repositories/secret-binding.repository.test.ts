import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSecretBindingRepository } from '@/lib/db/repositories/secret-binding.repository';
import type { SecretBinding } from '@/types/secret-binding';

function makeBinding(overrides: Partial<SecretBinding> & { id: ReturnType<typeof makeId> }): SecretBinding {
  return {
    workspaceId: 'default',
    skillInstanceId: makeId(100),
    requirementKey: 'api-token',
    vaultSecretRef: 'secret-1',
    status: 'active',
    lastValidatedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('DexieSecretBindingRepository', () => {
  let db: AppDatabase;
  let repo: DexieSecretBindingRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSecretBindingRepository(db.secretBindings);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets a binding', async () => {
    const binding = makeBinding({ id: makeId(1) });
    await repo.put(binding);
    const result = await repo.get(binding.id);
    expect(result).toBeDefined();
    expect(result!.requirementKey).toBe('api-token');
  });

  it('getByInstanceId returns bindings for the instance', async () => {
    const instId = makeId(100);
    await repo.bulkPut([
      makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'token-1' }),
      makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'token-2' }),
      makeBinding({ id: makeId(3), skillInstanceId: makeId(200), requirementKey: 'token-3' }),
    ]);
    const results = await repo.getByInstanceId(instId);
    expect(results).toHaveLength(2);
  });

  it('getByRequirementKey returns specific binding', async () => {
    const instId = makeId(100);
    await repo.bulkPut([
      makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'api-token' }),
      makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'webhook-secret' }),
    ]);
    const result = await repo.getByRequirementKey(instId, 'webhook-secret');
    expect(result).toBeDefined();
    expect(result!.requirementKey).toBe('webhook-secret');
  });

  it('getByRequirementKey returns undefined for non-existent key', async () => {
    const result = await repo.getByRequirementKey(makeId(100), 'nonexistent');
    expect(result).toBeUndefined();
  });

  it('listBySkillInstance returns bindings scoped to workspaceId and skillInstanceId', async () => {
    const instId = makeId(100);
    await repo.bulkPut([
      makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'key-1', workspaceId: 'ws-1' }),
      makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'key-2', workspaceId: 'ws-1' }),
      makeBinding({ id: makeId(3), skillInstanceId: instId, requirementKey: 'key-3', workspaceId: 'ws-2' }),
      makeBinding({ id: makeId(4), skillInstanceId: makeId(200), requirementKey: 'key-4', workspaceId: 'ws-1' }),
    ]);
    const results = await repo.listBySkillInstance('ws-1', instId);
    expect(results).toHaveLength(2);
    expect(results.every((b) => b.workspaceId === 'ws-1' && b.skillInstanceId === instId)).toBe(true);
  });

  it('listBySkillInstance returns empty array when none match', async () => {
    const results = await repo.listBySkillInstance('default', makeId(999));
    expect(results).toHaveLength(0);
  });

  it('upsert inserts a new binding', async () => {
    const binding = makeBinding({ id: makeId(1) });
    await repo.upsert(binding);
    const result = await repo.get(binding.id);
    expect(result).toBeDefined();
    expect(result!.requirementKey).toBe('api-token');
  });

  it('upsert overwrites an existing binding', async () => {
    const binding = makeBinding({ id: makeId(1), vaultSecretRef: 'original-ref' });
    await repo.put(binding);
    await repo.upsert({ ...binding, vaultSecretRef: 'updated-ref' });
    const result = await repo.get(binding.id);
    expect(result!.vaultSecretRef).toBe('updated-ref');
  });

  it('deleteByRequirementKey removes the matching binding', async () => {
    const instId = makeId(100);
    await repo.bulkPut([
      makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'target-key' }),
      makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'other-key' }),
    ]);
    await repo.deleteByRequirementKey('default', instId, 'target-key');
    const remaining = await repo.getByInstanceId(instId);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].requirementKey).toBe('other-key');
  });

  it('deleteByRequirementKey does nothing when key does not exist', async () => {
    const instId = makeId(100);
    await repo.put(makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'api-token' }));
    await repo.deleteByRequirementKey('default', instId, 'nonexistent');
    expect(await repo.count()).toBe(1);
  });

  it('deleteByRequirementKey scopes deletion to workspaceId', async () => {
    const instId = makeId(100);
    await repo.put(makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'api-token', workspaceId: 'ws-a' }));
    await repo.deleteByRequirementKey('ws-b', instId, 'api-token');
    expect(await repo.count()).toBe(1);
  });

  it('deleteBySkillInstance removes all bindings for the instance', async () => {
    const instId = makeId(100);
    await repo.bulkPut([
      makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'key-1' }),
      makeBinding({ id: makeId(2), skillInstanceId: instId, requirementKey: 'key-2' }),
      makeBinding({ id: makeId(3), skillInstanceId: makeId(200), requirementKey: 'key-3' }),
    ]);
    await repo.deleteBySkillInstance('default', instId);
    const remaining = await repo.getAll();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].skillInstanceId).toBe(makeId(200));
  });

  it('deleteBySkillInstance scopes deletion to workspaceId', async () => {
    const instId = makeId(100);
    await repo.put(makeBinding({ id: makeId(1), skillInstanceId: instId, requirementKey: 'key-1', workspaceId: 'ws-a' }));
    await repo.deleteBySkillInstance('ws-b', instId);
    expect(await repo.count()).toBe(1);
  });
});
