import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { AppDatabase } from '@/lib/db/database';
import { DexieApprovalRequestRepository } from '@/lib/db/repositories/approval.repository';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import type { ApprovalRequest, UUIDv7 } from '@/types';

function makeRequest(id: UUIDv7, overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id,
    runId: makeId(1),
    sessionId: makeId(2),
    action: 'self_modify_document',
    reason: 'Requires approval',
    options: ['approve', 'deny'],
    status: 'pending',
    gatedDecision: null,
    requestedAt: ts,
    ...overrides,
  };
}

describe('DexieApprovalRequestRepository (extended)', () => {
  let db: AppDatabase;
  let repo: DexieApprovalRequestRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieApprovalRequestRepository(db.approvalRequests);
  });

  it('getByStatus returns only matching status', async () => {
    await repo.put(makeRequest(makeId(200), { status: 'pending' }));
    await repo.put(makeRequest(makeId(201), { status: 'approved' }));
    await repo.put(makeRequest(makeId(202), { status: 'denied' }));

    const pending = await repo.getByStatus('pending');
    expect(pending).toHaveLength(1);
    expect(pending[0].id).toBe(makeId(200));

    const approved = await repo.getByStatus('approved');
    expect(approved).toHaveLength(1);
    expect(approved[0].id).toBe(makeId(201));
  });

  it('getPending returns only pending records', async () => {
    await repo.put(makeRequest(makeId(203), { status: 'pending' }));
    await repo.put(makeRequest(makeId(204), { status: 'pending' }));
    await repo.put(makeRequest(makeId(205), { status: 'cancelled' }));

    const pending = await repo.getPending();
    expect(pending).toHaveLength(2);
    expect(pending.every(r => r.status === 'pending')).toBe(true);
  });

  it('getPending returns empty when none pending', async () => {
    await repo.put(makeRequest(makeId(206), { status: 'approved' }));
    const pending = await repo.getPending();
    expect(pending).toHaveLength(0);
  });
});
