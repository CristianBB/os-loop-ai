import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillWorkspaceRepository } from '@/lib/db/repositories/skill-workspace.repository';
import { ConflictError } from '@/lib/workspace-run/errors';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { UUIDv7 } from '@/types';

const skillId = makeId(2);

function makeWorkspace(overrides: Partial<SkillWorkspace> & { id: UUIDv7 }): SkillWorkspace {
  return {
    skillId,
    name: 'Test Workspace',
    description: null,
    status: 'active',
    metadata: {},
    state: {},
    currentPhase: null,
    currentRole: null,
    lockVersion: 0,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('Optimistic Concurrency on SkillWorkspace', () => {
  let db: AppDatabase;
  let repo: DexieSkillWorkspaceRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillWorkspaceRepository(db.skillWorkspaces);
  });

  afterEach(async () => {
    await db.delete();
  });

  it('first put on new entity (lockVersion=0) sets lockVersion to 1', async () => {
    const ws = makeWorkspace({ id: makeId(1) });
    await repo.put(ws);

    const loaded = await repo.get(ws.id);
    expect(loaded).toBeDefined();
    expect(loaded!.lockVersion).toBe(1);
  });

  it('put with matching lockVersion succeeds and increments', async () => {
    const ws = makeWorkspace({ id: makeId(1) });
    await repo.put(ws);

    const loaded = await repo.get(ws.id);
    expect(loaded!.lockVersion).toBe(1);

    // Update with correct version
    const updated = { ...loaded!, name: 'Updated' };
    await repo.put(updated);

    const reloaded = await repo.get(ws.id);
    expect(reloaded!.lockVersion).toBe(2);
    expect(reloaded!.name).toBe('Updated');
  });

  it('put with stale lockVersion throws ConflictError', async () => {
    const ws = makeWorkspace({ id: makeId(1) });
    await repo.put(ws);

    // Read twice to simulate two tabs
    const tab1 = await repo.get(ws.id);
    const tab2 = await repo.get(ws.id);

    // Tab 1 writes successfully
    await repo.put({ ...tab1!, name: 'Tab 1 change' });

    // Tab 2 has stale lockVersion — should fail
    await expect(
      repo.put({ ...tab2!, name: 'Tab 2 change' }),
    ).rejects.toThrow(ConflictError);
  });

  it('put with lockVersion=0 (new entity) always succeeds', async () => {
    const ws1 = makeWorkspace({ id: makeId(1), lockVersion: 0 });
    await repo.put(ws1);

    // Putting a new entity with lockVersion=0 and same id replaces (treated as new)
    const ws2 = makeWorkspace({ id: makeId(2), lockVersion: 0 });
    await repo.put(ws2);

    const loaded = await repo.get(makeId(2));
    expect(loaded).toBeDefined();
    expect(loaded!.lockVersion).toBe(1);
  });

  it('bulkPut enforces optimistic locking (rejects stale version)', async () => {
    const ws = makeWorkspace({ id: makeId(1) });
    await repo.put(ws);

    // Read twice
    const fresh = await repo.get(ws.id);
    const stale = await repo.get(ws.id);

    // First write succeeds
    await repo.put({ ...fresh!, name: 'First update' });

    // bulkPut with stale version should throw
    await expect(
      repo.bulkPut([{ ...stale!, name: 'Stale update' }]),
    ).rejects.toThrow(ConflictError);
  });
});
