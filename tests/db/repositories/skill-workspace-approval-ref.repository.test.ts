import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillWorkspaceApprovalRefRepository } from '@/lib/db/repositories/skill-workspace-approval-ref.repository';
import type { SkillWorkspaceApprovalRef } from '@/types/skill-workspace';

function makeRef(overrides: Partial<SkillWorkspaceApprovalRef> & { id: ReturnType<typeof makeId> }): SkillWorkspaceApprovalRef {
  return {
    workspaceId: makeId(10),
    approvalId: makeId(50),
    kind: 'artifact_review',
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('DexieSkillWorkspaceApprovalRefRepository', () => {
  let db: AppDatabase;
  let repo: DexieSkillWorkspaceApprovalRefRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillWorkspaceApprovalRefRepository(db.skillWorkspaceApprovalRefs);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets an approval ref', async () => {
    const ref = makeRef({ id: makeId(1) });
    await repo.put(ref);
    const result = await repo.get(ref.id);
    expect(result).toBeDefined();
    expect(result!.kind).toBe('artifact_review');
  });

  it('getByWorkspaceId returns matching refs', async () => {
    const wsId = makeId(10);
    await repo.bulkPut([
      makeRef({ id: makeId(1), workspaceId: wsId }),
      makeRef({ id: makeId(2), workspaceId: wsId, approvalId: makeId(51) }),
      makeRef({ id: makeId(3), workspaceId: makeId(20) }),
    ]);
    const results = await repo.getByWorkspaceId(wsId);
    expect(results).toHaveLength(2);
    expect(results.every((r) => r.workspaceId === wsId)).toBe(true);
  });

  it('getByApprovalId returns matching refs', async () => {
    const approvalId = makeId(50);
    await repo.bulkPut([
      makeRef({ id: makeId(1), approvalId }),
      makeRef({ id: makeId(2), approvalId: makeId(51) }),
    ]);
    const results = await repo.getByApprovalId(approvalId);
    expect(results).toHaveLength(1);
    expect(results[0].approvalId).toBe(approvalId);
  });
});
