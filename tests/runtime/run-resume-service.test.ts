import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, AgentRun, RuntimeEvent, RuntimeEventType, RuntimeEventOf, RunCheckpoint, RunTrigger } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunCheckpointRepository } from '@/lib/db/repositories/interfaces';
import type { RunRuntimeManager } from '@/lib/runtime/run-runtime-manager';
import {
  StubAgentRunRepository,
  StubApprovalRequestRepository,
  StubApprovalDecisionRepository,
  makeApprovalRequest,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import { resumeRun } from '@/lib/runtime/run-resume-service';
import type { RunResumeServiceDeps } from '@/lib/runtime/run-resume-service';

function createStubEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
  const emitted: RuntimeEvent[] = [];
  return {
    emitted,
    subscribe: () => () => {},
    subscribeAll: () => () => {},
    emit: <T extends RuntimeEventType>(event: RuntimeEventOf<T>) => { emitted.push(event as RuntimeEvent); },
  };
}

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

function createStubRunRuntimeManager(options?: { throwOnResume?: Error }): RunRuntimeManager & { resumeCalls: Array<{ sessionId: string; interruptedRunId: string; checkpointId: string; trigger?: RunTrigger; bypassApprovalToolCallIds?: Set<string> }> } {
  const resumeCalls: Array<{ sessionId: string; interruptedRunId: string; checkpointId: string; trigger?: RunTrigger; bypassApprovalToolCallIds?: Set<string> }> = [];
  return {
    resumeCalls,
    async startRun() { return '' as UUIDv7; },
    async resumeRun(sessionId, interruptedRunId, checkpointId, trigger, bypassApprovalToolCallIds) {
      resumeCalls.push({ sessionId, interruptedRunId, checkpointId, trigger, bypassApprovalToolCallIds });
      if (options?.throwOnResume) throw options.throwOnResume;
      return '' as UUIDv7;
    },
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

const DEFAULT_TS = '2025-01-15T10:30:00.000Z' as IsoDateString;
const RUN_ID = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7;
const CHECKPOINT_ID = '01942e8f-8e3a-7000-8000-000000009000' as UUIDv7;
const REQUEST_ID = '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7;

function makePausedRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    id: RUN_ID,
    sessionId: SESSION_ID,
    trigger: 'user_message',
    status: 'waiting_approval',
    startedAt: DEFAULT_TS,
    completedAt: null,
    toolCallsExecuted: 1,
    error: null,
    predecessorRunId: null,
    retriedFromRunId: null,
    ...overrides,
  };
}

function makeCheckpoint(overrides: Partial<RunCheckpoint> = {}): RunCheckpoint {
  return {
    id: CHECKPOINT_ID,
    runId: RUN_ID,
    sessionId: SESSION_ID,
    phase: 'post_tool_calls_received',
    iteration: 1,
    lastUserMessageId: null,
    lastAssistantMessageId: null,
    pendingToolCalls: [{ id: 'call_gated_1', name: 'self_modify_document', args: { documentType: 'user_model', patch: {} } }],
    completedToolResults: [],
    completedToolCallIds: [],
    accumulatedRunMessages: [{ role: 'user', content: 'Help me' }],
    systemPrompt: 'You are helpful.',
    activeObjective: 'Help user',
    createdAt: DEFAULT_TS,
    ...overrides,
  };
}

describe('RunResumeService', () => {
  let runRepo: StubAgentRunRepository;
  let approvalRequestRepo: StubApprovalRequestRepository;
  let approvalDecisionRepo: StubApprovalDecisionRepository;
  let checkpointRepo: StubRunCheckpointRepository;
  let runRuntimeManager: ReturnType<typeof createStubRunRuntimeManager>;
  let eventBus: ReturnType<typeof createStubEventBus>;
  let deps: RunResumeServiceDeps;

  beforeEach(() => {
    runRepo = new StubAgentRunRepository();
    approvalRequestRepo = new StubApprovalRequestRepository();
    approvalDecisionRepo = new StubApprovalDecisionRepository();
    checkpointRepo = new StubRunCheckpointRepository();
    runRuntimeManager = createStubRunRuntimeManager();
    eventBus = createStubEventBus();
    deps = {
      runRepo,
      approvalRequestRepo,
      approvalDecisionRepo,
      checkpointRepo,
      runRuntimeManager,
      eventBus,
      idGen: makeSequentialIdGen(),
      tsGen: makeTimestampGen(),
    };
  });

  describe('approved request', () => {
    it('marks original run as interrupted and delegates to runtime manager', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(true);

      const updated = await runRepo.get(run.id);
      expect(updated!.status).toBe('interrupted');
      expect(updated!.error).toBe('Superseded by approval-resumed run');
      expect(updated!.completedAt).not.toBeNull();
    });

    it('calls runRuntimeManager.resumeRun with correct params', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      expect(runRuntimeManager.resumeCalls).toHaveLength(1);
      const call = runRuntimeManager.resumeCalls[0];
      expect(call.sessionId).toBe(SESSION_ID);
      expect(call.interruptedRunId).toBe(RUN_ID);
      expect(call.checkpointId).toBe(CHECKPOINT_ID);
      expect(call.trigger).toBe('approval_response');
      expect(call.bypassApprovalToolCallIds).toEqual(new Set(['call_gated_1']));
    });

    it('emits run.resumed event with approvalRequestId', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const resumedEvents = eventBus.emitted.filter(e => e.type === 'run.resumed');
      expect(resumedEvents).toHaveLength(1);
      expect(resumedEvents[0].payload).toMatchObject({
        runId: run.id,
        approvalRequestId: request.id,
      });
    });

    it('transitions approval to consumed on successful resume', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('consumed');
    });

    it('emits approval.consumed event on successful resume', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const consumed = eventBus.emitted.filter(e => e.type === 'approval.consumed');
      expect(consumed).toHaveLength(1);
      expect(consumed[0].payload).toMatchObject({
        requestId: request.id,
        runId: run.id,
        decision: 'approved',
        success: true,
      });
    });

    it('transitions run to failed when no checkpoint exists', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const updated = await runRepo.get(run.id);
      expect(updated!.status).toBe('failed');
      expect(updated!.error).toContain('No checkpoint found');
      expect(updated!.completedAt).not.toBeNull();
    });

    it('emits run.failed when no checkpoint exists', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const failedEvents = eventBus.emitted.filter(e => e.type === 'run.failed');
      expect(failedEvents).toHaveLength(1);
      expect(failedEvents[0].payload).toMatchObject({
        recoverable: true,
        partialResults: true,
      });
    });

    it('transitions run to failed when checkpoint phase is unsuitable', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint({ phase: 'pre_llm_call', pendingToolCalls: [] }));

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const updated = await runRepo.get(run.id);
      expect(updated!.status).toBe('failed');
      expect(updated!.error).toContain('not suitable for approval re-entry');
      expect(updated!.completedAt).not.toBeNull();
    });

    it('emits run.failed when checkpoint phase is unsuitable', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint({ phase: 'pre_llm_call', pendingToolCalls: [] }));

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const failedEvents = eventBus.emitted.filter(e => e.type === 'run.failed');
      expect(failedEvents).toHaveLength(1);
      expect(failedEvents[0].payload).toMatchObject({
        recoverable: true,
      });
    });

    it('transitions approval to resume_failed when no checkpoint exists', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(false);
      expect(result.error).toContain('No checkpoint found');

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('resume_failed');
    });

    it('transitions approval to resume_failed when checkpoint phase is invalid', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint({ phase: 'pre_llm_call', pendingToolCalls: [] }));

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not suitable for approval re-entry');

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('resume_failed');
    });

    it('emits approval.consumed with success false on checkpoint failure', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const consumed = eventBus.emitted.filter(e => e.type === 'approval.consumed');
      expect(consumed).toHaveLength(1);
      expect(consumed[0].payload).toMatchObject({
        decision: 'approved',
        success: false,
      });
    });

    it('transitions approval to resume_failed when runtime manager throws', async () => {
      const throwingManager = createStubRunRuntimeManager({ throwOnResume: new Error('Engine crash') });
      const throwDeps = { ...deps, runRuntimeManager: throwingManager };

      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(throwDeps, request.id);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Engine crash');

      const updatedRequest = await approvalRequestRepo.get(request.id);
      expect(updatedRequest!.status).toBe('resume_failed');
    });

    it('marks run as failed (not interrupted) when runtime manager throws', async () => {
      const throwingManager = createStubRunRuntimeManager({ throwOnResume: new Error('Engine crash') });
      const throwDeps = { ...deps, runRuntimeManager: throwingManager };

      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(throwDeps, request.id);

      const updatedRun = await runRepo.get(run.id);
      expect(updatedRun!.status).toBe('failed');
      expect(updatedRun!.error).toContain('Approval resume failed');
    });

    it('emits approval.consumed with success false when runtime manager throws', async () => {
      const throwingManager = createStubRunRuntimeManager({ throwOnResume: new Error('Engine crash') });
      const throwDeps = { ...deps, runRuntimeManager: throwingManager };

      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      await resumeRun(throwDeps, request.id);

      const consumed = eventBus.emitted.filter(e => e.type === 'approval.consumed');
      expect(consumed).toHaveLength(1);
      expect(consumed[0].payload).toMatchObject({
        decision: 'approved',
        success: false,
        error: 'Engine crash',
      });
    });

    it('returns error when checkpoint has empty pendingToolCalls', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint({ pendingToolCalls: [] }));

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not suitable for approval re-entry');
    });
  });

  describe('cancelled request', () => {
    it('marks run as failed', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'cancelled' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(true);

      const updated = await runRepo.get(run.id);
      expect(updated!.status).toBe('failed');
      expect(updated!.error).toContain('cancelled');
    });

    it('transitions approval to consumed', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'cancelled' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('consumed');
    });

    it('emits run.failed (not run.resumed)', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'cancelled' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const failed = eventBus.emitted.filter(e => e.type === 'run.failed');
      expect(failed).toHaveLength(1);
      const resumed = eventBus.emitted.filter(e => e.type === 'run.resumed');
      expect(resumed).toHaveLength(0);
    });

    it('emits approval.consumed with decision cancelled', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'cancelled' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const consumed = eventBus.emitted.filter(e => e.type === 'approval.consumed');
      expect(consumed).toHaveLength(1);
      expect(consumed[0].payload).toMatchObject({
        decision: 'cancelled',
        success: true,
      });
    });
  });

  describe('denied request', () => {
    it('marks run as completed', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'denied' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(true);

      const updated = await runRepo.get(run.id);
      expect(updated!.status).toBe('completed');
    });

    it('transitions approval to consumed', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'denied' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('consumed');
    });

    it('emits run.completed (not run.resumed)', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'denied' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const completed = eventBus.emitted.filter(e => e.type === 'run.completed');
      expect(completed).toHaveLength(1);
      const resumed = eventBus.emitted.filter(e => e.type === 'run.resumed');
      expect(resumed).toHaveLength(0);
    });

    it('emits approval.consumed with decision denied', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'denied' });
      await approvalRequestRepo.put(request);

      await resumeRun(deps, request.id);

      const consumed = eventBus.emitted.filter(e => e.type === 'approval.consumed');
      expect(consumed).toHaveLength(1);
      expect(consumed[0].payload).toMatchObject({
        decision: 'denied',
        success: true,
      });
    });
  });

  describe('idempotency and guards', () => {
    it('returns success no-op for already consumed approval', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'consumed' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(true);
      // No events emitted, no manager calls
      expect(eventBus.emitted).toHaveLength(0);
      expect(runRuntimeManager.resumeCalls).toHaveLength(0);
    });

    it('returns success no-op for resume_failed approval', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'resume_failed' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(true);
      expect(eventBus.emitted).toHaveLength(0);
    });

    it('rejects double-approval (second call finds run no longer waiting_approval)', async () => {
      const run = makePausedRun();
      await runRepo.put(run);
      await checkpointRepo.put(makeCheckpoint());

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      // First call succeeds and transitions to consumed
      const result1 = await resumeRun(deps, request.id);
      expect(result1.success).toBe(true);

      // Second call is idempotent no-op (status is now consumed)
      const result2 = await resumeRun(deps, request.id);
      expect(result2.success).toBe(true);
      // Manager was only called once
      expect(runRuntimeManager.resumeCalls).toHaveLength(1);
    });

    it('returns error if run is not in waiting_approval state', async () => {
      const run = makePausedRun({ status: 'completed' });
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'approved' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not waiting for approval');
    });

    it('returns error if approval request is not found', async () => {
      const result = await resumeRun(deps, '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('returns error if approval request is still pending', async () => {
      const run = makePausedRun();
      await runRepo.put(run);

      const request = makeApprovalRequest({ id: REQUEST_ID, runId: run.id, status: 'pending' });
      await approvalRequestRepo.put(request);

      const result = await resumeRun(deps, request.id);
      expect(result.success).toBe(false);
      expect(result.error).toContain('still pending');
    });
  });
});
