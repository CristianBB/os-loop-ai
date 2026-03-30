import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillWorkspaceArtifactRepository } from '@/lib/db/repositories/skill-workspace-artifact.repository';
import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';

function makeArtifact(overrides: Partial<SkillWorkspaceArtifact> & { id: ReturnType<typeof makeId> }): SkillWorkspaceArtifact {
  return {
    workspaceId: makeId(10),
    skillId: makeId(100),
    type: 'document',
    title: 'Test Artifact',
    status: 'draft',
    content: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('DexieSkillWorkspaceArtifactRepository', () => {
  let db: AppDatabase;
  let repo: DexieSkillWorkspaceArtifactRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillWorkspaceArtifactRepository(db.skillWorkspaceArtifacts);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets an artifact', async () => {
    const artifact = makeArtifact({ id: makeId(1) });
    await repo.put(artifact);
    const result = await repo.get(artifact.id);
    expect(result).toBeDefined();
    expect(result!.title).toBe('Test Artifact');
    expect(result!.status).toBe('draft');
  });

  it('getByWorkspaceId returns matching artifacts', async () => {
    const wsId = makeId(10);
    await repo.bulkPut([
      makeArtifact({ id: makeId(1), workspaceId: wsId, title: 'art-1' }),
      makeArtifact({ id: makeId(2), workspaceId: wsId, title: 'art-2' }),
      makeArtifact({ id: makeId(3), workspaceId: makeId(20), title: 'art-3' }),
    ]);
    const results = await repo.getByWorkspaceId(wsId);
    expect(results).toHaveLength(2);
    expect(results.every((a) => a.workspaceId === wsId)).toBe(true);
  });

  it('getByStatus filters correctly', async () => {
    await repo.bulkPut([
      makeArtifact({ id: makeId(1), title: 'draft-art', status: 'draft' }),
      makeArtifact({ id: makeId(2), title: 'approved-art', status: 'approved' }),
    ]);
    const results = await repo.getByStatus('approved');
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('approved-art');
  });

  it('getBySkillId returns matching artifacts', async () => {
    const skillId = makeId(100);
    await repo.bulkPut([
      makeArtifact({ id: makeId(1), skillId, title: 'skill-art' }),
      makeArtifact({ id: makeId(2), skillId: makeId(200), title: 'other-art' }),
    ]);
    const results = await repo.getBySkillId(skillId);
    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('skill-art');
  });
});
