import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, AgentRun, RuntimeEvent, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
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

const DEFAULT_TS = '2025-01-15T10:30:00.000Z' as IsoDateString;

function makePausedRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    sessionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    trigger: 'user_message',
    status: 'waiting_approval',
    startedAt: DEFAULT_TS,
    completedAt: null,
    toolCallsExecuted: 1,
    error: null,
    ...overrides,
  };
}

describe('RunResumeService', () => {
  let runRepo: StubAgentRunRepository;
  let approvalRequestRepo: StubApprovalRequestRepository;
  let approvalDecisionRepo: StubApprovalDecisionRepository;
  let eventBus: ReturnType<typeof createStubEventBus>;
  let deps: RunResumeServiceDeps;

  beforeEach(() => {
    runRepo = new StubAgentRunRepository();
    approvalRequestRepo = new StubApprovalRequestRepository();
    approvalDecisionRepo = new StubApprovalDecisionRepository();
    eventBus = createStubEventBus();
    deps = {
      runRepo,
      approvalRequestRepo,
      approvalDecisionRepo,
      eventBus,
      idGen: makeSequentialIdGen(),
      tsGen: makeTimestampGen(),
    };
  });

  it('emits run.resumed event on approved request', async () => {
    const run = makePausedRun();
    await runRepo.put(run);

    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
      runId: run.id,
      status: 'approved',
      gatedAction: { type: 'self_modify_document', documentType: 'user_model', patch: {} },
    });
    await approvalRequestRepo.put(request);

    const result = await resumeRun(deps, request.id);
    expect(result.success).toBe(true);

    const resumedEvents = eventBus.emitted.filter(e => e.type === 'run.resumed');
    expect(resumedEvents).toHaveLength(1);
    expect(resumedEvents[0].payload).toMatchObject({
      runId: run.id,
      approvalRequestId: request.id,
    });
  });

  it('updates run status from paused back to completed on approval', async () => {
    const run = makePausedRun();
    await runRepo.put(run);

    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
      runId: run.id,
      status: 'approved',
    });
    await approvalRequestRepo.put(request);

    await resumeRun(deps, request.id);

    const updated = await runRepo.get(run.id);
    expect(updated!.status).not.toBe('paused');
  });

  it('marks run as failed on cancelled request', async () => {
    const run = makePausedRun();
    await runRepo.put(run);

    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
      runId: run.id,
      status: 'cancelled',
    });
    await approvalRequestRepo.put(request);

    const result = await resumeRun(deps, request.id);
    expect(result.success).toBe(true);

    const updated = await runRepo.get(run.id);
    expect(updated!.status).toBe('failed');
    expect(updated!.error).toContain('cancelled');
  });

  it('marks run as completed on denied request', async () => {
    const run = makePausedRun();
    await runRepo.put(run);

    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
      runId: run.id,
      status: 'denied',
    });
    await approvalRequestRepo.put(request);

    const result = await resumeRun(deps, request.id);
    expect(result.success).toBe(true);

    const updated = await runRepo.get(run.id);
    expect(updated!.status).toBe('completed');
  });

  it('returns error if run is not in paused state', async () => {
    const run = makePausedRun({ status: 'completed' });
    await runRepo.put(run);

    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
      runId: run.id,
      status: 'approved',
    });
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

    const request = makeApprovalRequest({
      id: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
      runId: run.id,
      status: 'pending',
    });
    await approvalRequestRepo.put(request);

    const result = await resumeRun(deps, request.id);
    expect(result.success).toBe(false);
    expect(result.error).toContain('still pending');
  });
});
