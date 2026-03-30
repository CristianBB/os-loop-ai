import { describe, it, expect, beforeEach } from 'vitest';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { UUIDv7, RuntimeEvent, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunCheckpoint, RunTrigger } from '@/types';
import type { RunCheckpointRepository } from '@/lib/db/repositories/interfaces';
import type { RunRuntimeManager } from '@/lib/runtime/run-runtime-manager';
import {
  StubApprovalRequestRepository,
  StubApprovalDecisionRepository,
  StubAgentRunRepository,
  makeApprovalRequest,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import { createApprovalStore, type ApprovalStoreState } from '@/stores/approval-store';

class StubRunCheckpointRepository implements RunCheckpointRepository {
  items = new Map<string, RunCheckpoint>();
  async get(id: string) { return this.items.get(id); }
  async getAll() { return [...this.items.values()]; }
  async put(item: RunCheckpoint) { this.items.set(item.id, item); return item.id; }
  async bulkPut(items: RunCheckpoint[]) { items.forEach(i => this.items.set(i.id, i)); return items.map(i => i.id); }
  async delete(id: string) { this.items.delete(id); }
  async count() { return this.items.size; }
  async clear() { this.items.clear(); }
  async getByRunId(runId: string) { return [...this.items.values()].filter(c => c.runId === runId); }
  async getLatestByRunId(runId: string) { const items = await this.getByRunId(runId); return items[items.length - 1]; }
  async getBySessionId(sessionId: string) { return [...this.items.values()].filter(c => c.sessionId === sessionId); }
  async getByPhase(phase: string) { return [...this.items.values()].filter(c => c.phase === phase); }
  async deleteByRunId(runId: string) { for (const [k, v] of this.items) { if (v.runId === runId) this.items.delete(k); } }
}

function createStubRunRuntimeManager(): RunRuntimeManager & { resumeCalls: Array<{ sessionId: string; interruptedRunId: string; checkpointId: string; trigger?: RunTrigger; bypassApprovalToolCallIds?: Set<string> }> } {
  const resumeCalls: Array<{ sessionId: string; interruptedRunId: string; checkpointId: string; trigger?: RunTrigger; bypassApprovalToolCallIds?: Set<string> }> = [];
  return {
    resumeCalls,
    async startRun() { return '' as UUIDv7; },
    async resumeRun(sessionId, interruptedRunId, checkpointId, trigger, bypassApprovalToolCallIds) { resumeCalls.push({ sessionId, interruptedRunId, checkpointId, trigger, bypassApprovalToolCallIds }); return '' as UUIDv7; },
    async retryRun() { return '' as UUIDv7; },
    getActiveRun() { return null; },
    getActiveRunById() { return null; },
    getAllActiveRuns() { return []; },
    async cancelRun() {},
    subscribeToRunChanges() { return () => {}; },
    replayBufferedEvents() { return []; },
    dispose() {},
  };
}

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
      checkpointRepo: new StubRunCheckpointRepository(),
      runRuntimeManager: createStubRunRuntimeManager(),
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

  it('approveRequest surfaces resume failure as store error', async () => {
    // Approval resolves but run is missing so resume fails
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000070' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();

    await store.getState().approveRequest(request.id);

    expect(store.getState().error).toContain('resume failed');
  });

  it('approveRequest still removes from pending on resume failure', async () => {
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000071' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();
    expect(store.getState().pendingApprovals).toHaveLength(1);

    await store.getState().approveRequest(request.id);

    expect(store.getState().pendingApprovals).toHaveLength(0);
  });

  it('duplicate approveRequest is a safe no-op', async () => {
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000072' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();

    // First call resolves pending→approved
    await store.getState().approveRequest(request.id);
    // Second call — resolveApproval returns success:false, early return, no error thrown
    await store.getState().approveRequest(request.id);

    expect(store.getState().pendingApprovals).toHaveLength(0);
  });

  it('clears previous error when a new approval action starts', async () => {
    // Set an initial error by approving a request with no run
    const req1 = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000075' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(req1);
    await store.getState().loadPendingApprovals();
    await store.getState().approveRequest(req1.id);
    expect(store.getState().error).not.toBeNull();

    // Now deny a different request — error should be cleared at the start
    const req2 = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000076' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(req2);
    await store.getState().loadPendingApprovals();

    // Capture the intermediate state — error must be cleared before resolve runs
    let errorDuringAction: string | null = 'not-checked';
    const unsub = store.subscribe((state) => {
      if (errorDuringAction === 'not-checked' && state.error === null) {
        errorDuringAction = null;
      }
    });
    await store.getState().denyRequest(req2.id);
    unsub();

    expect(errorDuringAction).toBeNull();
  });

  it('denyRequest surfaces processing failure as store error', async () => {
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000073' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();

    await store.getState().denyRequest(request.id);

    // No run in waiting_approval state, so resumeRun fails
    expect(store.getState().error).toContain('processing failed');
  });

  it('cancelRequest surfaces processing failure as store error', async () => {
    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000074' as UUIDv7,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);
    await store.getState().loadPendingApprovals();

    await store.getState().cancelRequest(request.id);

    expect(store.getState().error).toContain('processing failed');
  });
});
