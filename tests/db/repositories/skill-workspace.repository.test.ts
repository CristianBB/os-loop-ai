import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillWorkspaceRepository } from '@/lib/db/repositories/skill-workspace.repository';
import type { SkillWorkspace } from '@/types/skill-workspace';

function makeWorkspace(overrides: Partial<SkillWorkspace> & { id: ReturnType<typeof makeId> }): SkillWorkspace {
  return {
    skillId: makeId(100),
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

describe('DexieSkillWorkspaceRepository', () => {
  let db: AppDatabase;
  let repo: DexieSkillWorkspaceRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillWorkspaceRepository(db.skillWorkspaces);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets a workspace', async () => {
    const ws = makeWorkspace({ id: makeId(1) });
    await repo.put(ws);
    const result = await repo.get(ws.id);
    expect(result).toBeDefined();
    expect(result!.name).toBe('Test Workspace');
    expect(result!.status).toBe('active');
  });

  it('getBySkillId returns matching workspaces', async () => {
    const skillId = makeId(100);
    await repo.bulkPut([
      makeWorkspace({ id: makeId(1), skillId, name: 'ws-1' }),
      makeWorkspace({ id: makeId(2), skillId, name: 'ws-2' }),
      makeWorkspace({ id: makeId(3), skillId: makeId(200), name: 'ws-3' }),
    ]);
    const results = await repo.getBySkillId(skillId);
    expect(results).toHaveLength(2);
    expect(results.every((ws) => ws.skillId === skillId)).toBe(true);
  });

  it('getByStatus filters correctly', async () => {
    await repo.bulkPut([
      makeWorkspace({ id: makeId(1), name: 'active-ws', status: 'active' }),
      makeWorkspace({ id: makeId(2), name: 'paused-ws', status: 'paused' }),
      makeWorkspace({ id: makeId(3), name: 'archived-ws', status: 'archived' }),
    ]);
    const results = await repo.getByStatus('paused');
    expect(results).toHaveLength(1);
    expect(results[0].name).toBe('paused-ws');
  });

  it('getByName returns matching workspace', async () => {
    const skillId = makeId(100);
    await repo.put(makeWorkspace({ id: makeId(1), skillId, name: 'my-project' }));
    const result = await repo.getByName(skillId, 'my-project');
    expect(result).toBeDefined();
    expect(result!.name).toBe('my-project');
  });

  it('getByName returns undefined when not found', async () => {
    const result = await repo.getByName(makeId(100), 'nonexistent');
    expect(result).toBeUndefined();
  });

  it('getByName scopes to skillId', async () => {
    await repo.put(makeWorkspace({ id: makeId(1), skillId: makeId(100), name: 'shared-name' }));
    const result = await repo.getByName(makeId(200), 'shared-name');
    expect(result).toBeUndefined();
  });
});
