import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillInstanceRepository } from '@/lib/db/repositories/skill-instance.repository';
import type { SkillInstance } from '@/types/skill-instance';

function makeInst(overrides: Partial<SkillInstance> & { id: ReturnType<typeof makeId> }): SkillInstance {
  return {
    workspaceId: 'default',
    skillDefinitionId: makeId(100),
    selectedVersionId: makeId(200),
    instanceKey: 'test-instance',
    displayName: 'Test Instance',
    purpose: null,
    status: 'ready',
    isDefault: true,
    configValues: {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('DexieSkillInstanceRepository', () => {
  let db: AppDatabase;
  let repo: DexieSkillInstanceRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillInstanceRepository(db.skillInstances);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets an instance', async () => {
    const inst = makeInst({ id: makeId(1) });
    await repo.put(inst);
    const result = await repo.get(inst.id);
    expect(result).toBeDefined();
    expect(result!.instanceKey).toBe('test-instance');
  });

  it('getByDefinitionId returns matching instances', async () => {
    const defId = makeId(100);
    await repo.bulkPut([
      makeInst({ id: makeId(1), skillDefinitionId: defId, instanceKey: 'inst-1' }),
      makeInst({ id: makeId(2), skillDefinitionId: defId, instanceKey: 'inst-2', isDefault: false }),
      makeInst({ id: makeId(3), skillDefinitionId: makeId(200), instanceKey: 'inst-3' }),
    ]);
    const results = await repo.getByDefinitionId(defId);
    expect(results).toHaveLength(2);
  });

  it('getByInstanceKey returns matching instance', async () => {
    await repo.put(makeInst({ id: makeId(1), instanceKey: 'email-personal' }));
    const result = await repo.getByInstanceKey('default', 'email-personal');
    expect(result).toBeDefined();
    expect(result!.instanceKey).toBe('email-personal');
  });

  it('getByStatus filters correctly', async () => {
    await repo.bulkPut([
      makeInst({ id: makeId(1), instanceKey: 'ready-inst', status: 'ready' }),
      makeInst({ id: makeId(2), instanceKey: 'disabled-inst', status: 'disabled', isDefault: false }),
    ]);
    const results = await repo.getByStatus('disabled');
    expect(results).toHaveLength(1);
    expect(results[0].instanceKey).toBe('disabled-inst');
  });

  it('getDefaults returns only default instances', async () => {
    await repo.bulkPut([
      makeInst({ id: makeId(1), instanceKey: 'default-inst', isDefault: true }),
      makeInst({ id: makeId(2), instanceKey: 'non-default-inst', isDefault: false }),
    ]);
    const results = await repo.getDefaults();
    expect(results).toHaveLength(1);
    expect(results[0].isDefault).toBe(true);
  });

  it('listByWorkspace returns only instances for that workspace', async () => {
    await repo.bulkPut([
      makeInst({ id: makeId(1), instanceKey: 'inst-a', workspaceId: 'ws-1' }),
      makeInst({ id: makeId(2), instanceKey: 'inst-b', workspaceId: 'ws-1' }),
      makeInst({ id: makeId(3), instanceKey: 'inst-c', workspaceId: 'ws-2' }),
    ]);
    const results = await repo.listByWorkspace('ws-1');
    expect(results).toHaveLength(2);
    expect(results.every((i) => i.workspaceId === 'ws-1')).toBe(true);
  });

  it('listByWorkspace returns empty array when workspace has no instances', async () => {
    const results = await repo.listByWorkspace('empty-workspace');
    expect(results).toHaveLength(0);
  });

  it('listBySkillDefinition returns instances scoped to workspaceId and skillDefinitionId', async () => {
    const defId = makeId(100);
    await repo.bulkPut([
      makeInst({ id: makeId(1), instanceKey: 'inst-a', skillDefinitionId: defId, workspaceId: 'ws-1' }),
      makeInst({ id: makeId(2), instanceKey: 'inst-b', skillDefinitionId: defId, workspaceId: 'ws-1', isDefault: false }),
      makeInst({ id: makeId(3), instanceKey: 'inst-c', skillDefinitionId: defId, workspaceId: 'ws-2' }),
      makeInst({ id: makeId(4), instanceKey: 'inst-d', skillDefinitionId: makeId(200), workspaceId: 'ws-1', isDefault: false }),
    ]);
    const results = await repo.listBySkillDefinition('ws-1', defId);
    expect(results).toHaveLength(2);
    expect(results.every((i) => i.workspaceId === 'ws-1' && i.skillDefinitionId === defId)).toBe(true);
  });

  it('archive sets status to archived and sets archivedAt', async () => {
    const inst = makeInst({ id: makeId(1), instanceKey: 'to-archive', status: 'ready' });
    await repo.put(inst);
    const archivedAt = '2025-06-01T00:00:00.000Z';
    await repo.archive('default', inst.id, archivedAt as Parameters<typeof repo.archive>[2]);
    const result = await repo.get(inst.id);
    expect(result).toBeDefined();
    expect(result!.status).toBe('archived');
    expect(result!.archivedAt).toBe(archivedAt);
    expect(result!.updatedAt).toBe(archivedAt);
  });

  it('archive does nothing when id belongs to a different workspace', async () => {
    const inst = makeInst({ id: makeId(1), instanceKey: 'other-ws-inst', workspaceId: 'ws-a' });
    await repo.put(inst);
    await repo.archive('ws-b', inst.id, '2025-06-01T00:00:00.000Z' as Parameters<typeof repo.archive>[2]);
    const result = await repo.get(inst.id);
    expect(result!.status).toBe('ready');
  });

  it('existsByInstanceKey returns true when key exists', async () => {
    await repo.put(makeInst({ id: makeId(1), instanceKey: 'existing-key' }));
    const result = await repo.existsByInstanceKey('default', 'existing-key');
    expect(result).toBe(true);
  });

  it('existsByInstanceKey returns false when key does not exist', async () => {
    const result = await repo.existsByInstanceKey('default', 'nonexistent-key');
    expect(result).toBe(false);
  });

  it('existsByInstanceKey scopes check to workspaceId', async () => {
    await repo.put(makeInst({ id: makeId(1), instanceKey: 'my-key', workspaceId: 'ws-a' }));
    const result = await repo.existsByInstanceKey('ws-b', 'my-key');
    expect(result).toBe(false);
  });

  it('unsetDefaultForSkillDefinition clears isDefault for all matching instances', async () => {
    const defId = makeId(100);
    await repo.bulkPut([
      makeInst({ id: makeId(1), instanceKey: 'inst-a', skillDefinitionId: defId, isDefault: true }),
      makeInst({ id: makeId(2), instanceKey: 'inst-b', skillDefinitionId: defId, isDefault: true }),
      makeInst({ id: makeId(3), instanceKey: 'inst-c', skillDefinitionId: makeId(200), isDefault: true }),
    ]);
    await repo.unsetDefaultForSkillDefinition('default', defId);
    const a = await repo.get(makeId(1));
    const b = await repo.get(makeId(2));
    const c = await repo.get(makeId(3));
    expect(a!.isDefault).toBe(false);
    expect(b!.isDefault).toBe(false);
    expect(c!.isDefault).toBe(true);
  });

  it('unsetDefaultForSkillDefinition scopes to workspaceId', async () => {
    const defId = makeId(100);
    await repo.put(makeInst({ id: makeId(1), instanceKey: 'inst-a', skillDefinitionId: defId, workspaceId: 'ws-a', isDefault: true }));
    await repo.unsetDefaultForSkillDefinition('ws-b', defId);
    const result = await repo.get(makeId(1));
    expect(result!.isDefault).toBe(true);
  });
});
