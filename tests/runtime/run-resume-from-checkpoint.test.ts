import { describe, it, expect, vi } from 'vitest';
import type {
  UUIDv7,
  IsoDateString,
  AgentRun,
  RunCheckpoint,
  RuntimeEvent,
} from '@/types';
import type { RunResumeServiceDeps } from '@/lib/runtime/run-resume-service';
import { resumeRunFromCheckpoint } from '@/lib/runtime/run-resume-service';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

function createMockRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    id: 'run-1' as UUIDv7,
    sessionId: 'session-1' as UUIDv7,
    trigger: 'user_message',
    status: 'interrupted',
    startedAt: '2026-03-25T00:00:00.000Z' as IsoDateString,
    completedAt: null,
    toolCallsExecuted: 2,
    error: 'Interrupted by page reload',
    predecessorRunId: null,
    retriedFromRunId: null,
    ...overrides,
  };
}

function createMockCheckpoint(overrides: Partial<RunCheckpoint> = {}): RunCheckpoint {
  return {
    id: 'cp-1' as UUIDv7,
    runId: 'run-1' as UUIDv7,
    sessionId: 'session-1' as UUIDv7,
    phase: 'pre_llm_call',
    iteration: 3,
    lastUserMessageId: null,
    lastAssistantMessageId: null,
    pendingToolCalls: [],
    completedToolResults: [],
    accumulatedRunMessages: [{ role: 'user', content: 'test' }],
    completedToolCallIds: [],
    systemPrompt: 'You are an AI assistant',
    activeObjective: 'Help the user',
    createdAt: '2026-03-25T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

function createMockDeps(overrides: Partial<RunResumeServiceDeps> = {}): RunResumeServiceDeps {
  const events: RuntimeEvent[] = [];
  const bus = createRuntimeEventBus({ idGen, tsGen });
  bus.subscribeAll((e) => events.push(e));

  return {
    runRepo: {
      get: vi.fn().mockResolvedValue(createMockRun()),
      put: vi.fn().mockResolvedValue('run-1'),
      delete: vi.fn(),
      toArray: vi.fn().mockResolvedValue([]),
      getBySessionId: vi.fn().mockResolvedValue([]),
      getByStatus: vi.fn().mockResolvedValue([]),
    },
    approvalRequestRepo: {
      get: vi.fn().mockResolvedValue(null),
      put: vi.fn(),
      delete: vi.fn(),
      toArray: vi.fn().mockResolvedValue([]),
      getByRunId: vi.fn().mockResolvedValue([]),
      getByStatus: vi.fn().mockResolvedValue([]),
    },
    approvalDecisionRepo: {
      get: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
      toArray: vi.fn().mockResolvedValue([]),
      getByRequestId: vi.fn().mockResolvedValue([]),
    },
    checkpointRepo: {
      get: vi.fn().mockResolvedValue(createMockCheckpoint()),
      put: vi.fn(),
      delete: vi.fn(),
      toArray: vi.fn().mockResolvedValue([]),
      getByRunId: vi.fn().mockResolvedValue([createMockCheckpoint()]),
      getLatestByRunId: vi.fn().mockResolvedValue(createMockCheckpoint()),
      deleteByRunId: vi.fn(),
    },
    runRuntimeManager: {
      startRun: vi.fn(),
      resumeRun: vi.fn().mockResolvedValue('run-2' as UUIDv7),
      retryRun: vi.fn(),
      getActiveRun: vi.fn().mockReturnValue(null),
      getActiveRunById: vi.fn().mockReturnValue(null),
      getAllActiveRuns: vi.fn().mockReturnValue([]),
      cancelRun: vi.fn(),
      subscribeToRunChanges: vi.fn().mockReturnValue(() => {}),
      replayBufferedEvents: vi.fn().mockReturnValue([]),
      dispose: vi.fn(),
    },
    eventBus: bus,
    idGen,
    tsGen,
    _events: events, // test helper
    ...overrides,
  } as RunResumeServiceDeps & { _events: RuntimeEvent[] };
}

describe('resumeRunFromCheckpoint', () => {
  it('resumes an interrupted run from a valid checkpoint', async () => {
    const deps = createMockDeps();
    const result = await resumeRunFromCheckpoint(deps, 'run-1' as UUIDv7, 'cp-1' as UUIDv7);

    expect(result.success).toBe(true);
    expect(deps.runRepo.put).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'interrupted', error: expect.stringContaining('Superseded') }),
    );
    expect(deps.runRuntimeManager.resumeRun).toHaveBeenCalledWith(
      'session-1',
      'run-1',
      'cp-1',
      'recovery',
      undefined,
    );

    const events = (deps as RunResumeServiceDeps & { _events: RuntimeEvent[] })._events;
    const resumed = events.find((e) => e.type === 'run.resumed');
    expect(resumed).toBeDefined();
    expect(resumed!.payload).toEqual(
      expect.objectContaining({ runId: 'run-1', checkpointId: 'cp-1' }),
    );
  });

  it('fails if run is not found', async () => {
    const deps = createMockDeps({
      runRepo: {
        get: vi.fn().mockResolvedValue(undefined),
        put: vi.fn(),
        delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getBySessionId: vi.fn().mockResolvedValue([]),
        getByStatus: vi.fn().mockResolvedValue([]),
      },
    });

    const result = await resumeRunFromCheckpoint(deps, 'run-missing' as UUIDv7, 'cp-1' as UUIDv7);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('fails if run is not in interrupted status', async () => {
    const deps = createMockDeps({
      runRepo: {
        get: vi.fn().mockResolvedValue(createMockRun({ status: 'completed' })),
        put: vi.fn(),
        delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getBySessionId: vi.fn().mockResolvedValue([]),
        getByStatus: vi.fn().mockResolvedValue([]),
      },
    });

    const result = await resumeRunFromCheckpoint(deps, 'run-1' as UUIDv7, 'cp-1' as UUIDv7);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not interrupted');
  });

  it('fails if checkpoint is not found', async () => {
    const deps = createMockDeps({
      checkpointRepo: {
        get: vi.fn().mockResolvedValue(undefined),
        put: vi.fn(),
        delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getByRunId: vi.fn().mockResolvedValue([]),
        getLatestByRunId: vi.fn().mockResolvedValue(undefined),
        deleteByRunId: vi.fn(),
      },
    });

    const result = await resumeRunFromCheckpoint(deps, 'run-1' as UUIDv7, 'cp-1' as UUIDv7);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Checkpoint');
  });

  it('fails if checkpoint is not valid for resume', async () => {
    const badCheckpoint = createMockCheckpoint({
      phase: 'post_tool_calls_received', // not safe for resume
      systemPrompt: 'prompt',
      accumulatedRunMessages: [{ role: 'user', content: 'test' }],
    });
    const deps = createMockDeps({
      checkpointRepo: {
        get: vi.fn().mockResolvedValue(badCheckpoint),
        put: vi.fn(),
        delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getByRunId: vi.fn().mockResolvedValue([badCheckpoint]),
        getLatestByRunId: vi.fn().mockResolvedValue(badCheckpoint),
        deleteByRunId: vi.fn(),
      },
    });

    const result = await resumeRunFromCheckpoint(deps, 'run-1' as UUIDv7, 'cp-1' as UUIDv7);
    expect(result.success).toBe(false);
    expect(result.error).toContain('not valid for resume');
  });

  it('returns failure if runRuntimeManager.resumeRun throws', async () => {
    const deps = createMockDeps();
    (deps.runRuntimeManager.resumeRun as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Engine failure'),
    );

    const result = await resumeRunFromCheckpoint(deps, 'run-1' as UUIDv7, 'cp-1' as UUIDv7);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Engine failure');
  });
});
