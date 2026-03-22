import { describe, it, expect, beforeEach } from 'vitest';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { UUIDv7, RuntimeEvent, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  StubApprovalRequestRepository,
  StubApprovalDecisionRepository,
  StubAgentRunRepository,
  makeApprovalRequest,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import { createApprovalStore, type ApprovalStoreState } from '@/stores/approval-store';

function createStubEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
  const emitted: RuntimeEvent[] = [];
  return {
    emitted,
    subscribe: () => () => {},
    subscribeAll: () => () => {},
    emit: <T extends RuntimeEventType>(event: RuntimeEventOf<T>) => { emitted.push(event as RuntimeEvent); },
  };
}

describe('ApprovalStore', () => {
  let store: StoreApi<ApprovalStoreState>;
  let approvalRequestRepo: StubApprovalRequestRepository;
  let approvalDecisionRepo: StubApprovalDecisionRepository;
  let runRepo: StubAgentRunRepository;
  let eventBus: ReturnType<typeof createStubEventBus>;

  beforeEach(() => {
    approvalRequestRepo = new StubApprovalRequestRepository();
    approvalDecisionRepo = new StubApprovalDecisionRepository();
    runRepo = new StubAgentRunRepository();
    eventBus = createStubEventBus();

    store = createApprovalStore({
      approvalRequestRepo,
      approvalDecisionRepo,
      runRepo,
      eventBus,
      idGen: makeSequentialIdGen(),
      tsGen: makeTimestampGen(),
    });
  });

  it('loadPendingApprovals populates state', async () => {
    await approvalRequestRepo.put(
      makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7, status: 'pending' }),
    );
    await approvalRequestRepo.put(
      makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000061' as UUIDv7, status: 'approved' }),
    );

    await store.getState().loadPendingApprovals();
    expect(store.getState().pendingApprovals).toHaveLength(1);
    expect(store.getState().pendingApprovals[0].id).toBe('01942e8f-8e3a-7000-8000-000000000060');
  });

  it('approveRequest resolves and removes from pending', async () => {
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000062' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();

    expect(store.getState().pendingApprovals).toHaveLength(1);

    await store.getState().approveRequest(request.id);

    expect(store.getState().pendingApprovals).toHaveLength(0);

    const updated = await approvalRequestRepo.get(request.id);
    expect(updated!.status).toBe('approved');
  });

  it('denyRequest resolves and removes from pending', async () => {
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000063' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();

    await store.getState().denyRequest(request.id);

    expect(store.getState().pendingApprovals).toHaveLength(0);

    const updated = await approvalRequestRepo.get(request.id);
    expect(updated!.status).toBe('denied');
  });

  it('cancelRequest resolves and removes from pending', async () => {
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000064' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();

    await store.getState().cancelRequest(request.id);

    expect(store.getState().pendingApprovals).toHaveLength(0);

    const updated = await approvalRequestRepo.get(request.id);
    expect(updated!.status).toBe('cancelled');
  });

  it('selectApproval updates selectedApprovalId', () => {
    const id = '01942e8f-8e3a-7000-8000-000000000065' as UUIDv7;
    store.getState().selectApproval(id);
    expect(store.getState().selectedApprovalId).toBe(id);

    store.getState().selectApproval(null);
    expect(store.getState().selectedApprovalId).toBeNull();
  });
});
