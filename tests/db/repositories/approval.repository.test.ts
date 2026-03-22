import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieApprovalRequestRepository,
  DexieApprovalDecisionRepository,
} from '@/lib/db/repositories/approval.repository';
import type { ApprovalRequest, ApprovalDecisionRecord } from '@/types';

describe('DexieApprovalRequestRepository', () => {
  let db: AppDatabase;
  let repo: DexieApprovalRequestRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieApprovalRequestRepository(db.approvalRequests);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const request: ApprovalRequest = {
    id: makeId(1),
    runId: makeId(10),
    sessionId: makeId(11),
    action: 'delete-file',
    reason: 'Cleaning up',
    options: ['approve', 'deny'],
    status: 'pending',
    gatedDecision: null,
    requestedAt: ts,
  };

  it('puts and gets a request', async () => {
    await repo.put(request);
    const result = await repo.get(request.id);
    expect(result).toBeDefined();
    expect(result!.action).toBe('delete-file');
  });

  it('getByRunId returns requests for a run', async () => {
    const other: ApprovalRequest = { ...request, id: makeId(2), runId: makeId(99) };
    await repo.bulkPut([request, other]);
    const results = await repo.getByRunId(makeId(10));
    expect(results).toHaveLength(1);
  });
});

describe('DexieApprovalDecisionRepository', () => {
  let db: AppDatabase;
  let repo: DexieApprovalDecisionRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieApprovalDecisionRepository(db.approvalDecisions);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const decision: ApprovalDecisionRecord = {
    id: makeId(1),
    requestId: makeId(10),
    decision: 'approve',
    resolvedBy: 'user',
    resolvedAt: ts,
  };

  it('puts and gets a decision', async () => {
    await repo.put(decision);
    const result = await repo.get(decision.id);
    expect(result).toBeDefined();
    expect(result!.decision).toBe('approve');
  });

  it('getByRequestId returns decisions for a request', async () => {
    await repo.put(decision);
    const results = await repo.getByRequestId(makeId(10));
    expect(results).toHaveLength(1);
  });
});
