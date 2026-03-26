import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent, AgentRun, RunCheckpoint } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createWakeLockManager, type WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import { createDeviceRequestWakeLockHandler } from '@/lib/tools/handlers/runtime/device-request-wake-lock';
import { createDeviceReleaseWakeLockHandler } from '@/lib/tools/handlers/runtime/device-release-wake-lock';
import { shouldSuggestWakeLock } from '@/lib/capabilities/wake-lock/suggest-wake-lock';
import { resumeRunFromCheckpoint } from '@/lib/runtime/run-resume-service';
import type { RunResumeServiceDeps } from '@/lib/runtime/run-resume-service';

// --- Mock wake lock sentinel ---

function createMockSentinel() {
  const listeners = new Map<string, Set<() => void>>();
  return {
    released: false,
    addEventListener(event: string, cb: () => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(cb);
    },
    removeEventListener(event: string, cb: () => void) {
      listeners.get(event)?.delete(cb);
    },
    async release() {
      this.released = true;
      for (const cb of listeners.get('release') ?? []) cb();
    },
    _fireRelease() {
      this.released = true;
      for (const cb of listeners.get('release') ?? []) cb();
    },
  };
}

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

describe('Wake Lock Lifecycle Integration', () => {
  let manager: WakeLockManager;
  let events: RuntimeEvent[];
  let mockSentinel: ReturnType<typeof createMockSentinel>;
  let visibilityListeners: Array<() => void>;

  beforeEach(() => {
    counter = 0;
    mockSentinel = createMockSentinel();
    visibilityListeners = [];

    Object.defineProperty(navigator, 'wakeLock', {
      value: { request: vi.fn().mockResolvedValue(mockSentinel) },
      writable: true,
      configurable: true,
    });

    vi.spyOn(document, 'addEventListener').mockImplementation((event: string, cb: unknown) => {
      if (event === 'visibilitychange') visibilityListeners.push(cb as () => void);
    });
    vi.spyOn(document, 'removeEventListener').mockImplementation(() => {});

    const bus = createRuntimeEventBus({ idGen, tsGen });
    events = [];
    bus.subscribeAll((e) => events.push(e));
    manager = createWakeLockManager({ eventBus: bus, idGen, tsGen });
  });

  afterEach(() => {
    manager.dispose();
    vi.restoreAllMocks();
  });

  it('full lifecycle: agent acquires wake lock → run completes → lock released', async () => {
    const runId = 'run-lifecycle' as UUIDv7;

    // Agent calls device_request_wake_lock tool
    const requestHandler = createDeviceRequestWakeLockHandler({ wakeLockManager: manager });
    const result = await requestHandler.execute(
      { reason: 'Processing large dataset' },
      { runId, executionId: 'exec-1' as UUIDv7, policySet: null },
    );
    expect(result).toEqual({ acquired: true });
    expect(manager.isActive()).toBe(true);

    // Run completes — agent calls device_release_wake_lock
    const releaseHandler = createDeviceReleaseWakeLockHandler({ wakeLockManager: manager });
    await releaseHandler.execute(
      {},
      { runId, executionId: 'exec-2' as UUIDv7, policySet: null },
    );
    expect(manager.isActive()).toBe(false);

    // Verify event sequence
    const eventTypes = events.map((e) => e.type);
    expect(eventTypes).toContain('wake_lock.acquired');
    expect(eventTypes).toContain('wake_lock.released');
  });

  it('wake lock lost by system → reacquired on visibility change', async () => {
    const runId = 'run-visibility' as UUIDv7;
    await manager.acquire(runId);
    expect(manager.isActive()).toBe(true);

    // System releases (e.g., tab hidden)
    mockSentinel._fireRelease();
    expect(manager.isActive()).toBe(false);

    // New sentinel for reacquire
    const newSentinel = createMockSentinel();
    (navigator.wakeLock.request as ReturnType<typeof vi.fn>).mockResolvedValue(newSentinel);

    // Tab becomes visible
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible', writable: true, configurable: true,
    });
    for (const cb of visibilityListeners) cb();

    await vi.waitFor(() => {
      expect(manager.isActive()).toBe(true);
    });

    const eventTypes = events.map((e) => e.type);
    expect(eventTypes).toContain('wake_lock.acquired');
    expect(eventTypes).toContain('wake_lock.released');
    expect(eventTypes).toContain('wake_lock.reacquired');
  });

  it('interrupted run resumes from checkpoint on boot', async () => {
    const runId = 'run-interrupted' as UUIDv7;
    const checkpointId = 'cp-boot' as UUIDv7;

    const mockRun: AgentRun = {
      id: runId,
      sessionId: 'session-boot' as UUIDv7,
      trigger: 'user_message',
      status: 'interrupted',
      startedAt: '2026-03-25T00:00:00.000Z' as IsoDateString,
      completedAt: null,
      toolCallsExecuted: 3,
      error: 'Run interrupted by page reload',
      predecessorRunId: null,
      retriedFromRunId: null,
    };

    const mockCheckpoint: RunCheckpoint = {
      id: checkpointId,
      runId,
      sessionId: 'session-boot' as UUIDv7,
      phase: 'pre_llm_call',
      iteration: 2,
      lastUserMessageId: null,
      lastAssistantMessageId: null,
      pendingToolCalls: [],
      completedToolResults: [],
      accumulatedRunMessages: [{ role: 'user', content: 'Continue the analysis' }],
      completedToolCallIds: [],
      systemPrompt: 'You are an AI assistant',
      activeObjective: 'Analyze dataset',
      createdAt: '2026-03-25T12:00:00.000Z' as IsoDateString,
    };

    const bus = createRuntimeEventBus({ idGen, tsGen });
    const resumeEvents: RuntimeEvent[] = [];
    bus.subscribeAll((e) => resumeEvents.push(e));

    const deps: RunResumeServiceDeps = {
      runRepo: {
        get: vi.fn().mockResolvedValue(mockRun),
        put: vi.fn().mockResolvedValue(runId),
        delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getBySessionId: vi.fn().mockResolvedValue([]),
        getByStatus: vi.fn().mockResolvedValue([]),
      },
      approvalRequestRepo: {
        get: vi.fn(), put: vi.fn(), delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getByRunId: vi.fn().mockResolvedValue([]),
        getByStatus: vi.fn().mockResolvedValue([]),
      },
      approvalDecisionRepo: {
        get: vi.fn(), put: vi.fn(), delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getByRequestId: vi.fn().mockResolvedValue([]),
      },
      checkpointRepo: {
        get: vi.fn().mockResolvedValue(mockCheckpoint),
        put: vi.fn(), delete: vi.fn(),
        toArray: vi.fn().mockResolvedValue([]),
        getByRunId: vi.fn().mockResolvedValue([mockCheckpoint]),
        getLatestByRunId: vi.fn().mockResolvedValue(mockCheckpoint),
        deleteByRunId: vi.fn(),
      },
      runRuntimeManager: {
        startRun: vi.fn(),
        resumeRun: vi.fn().mockResolvedValue('run-new' as UUIDv7),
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
    };

    const result = await resumeRunFromCheckpoint(deps, runId, checkpointId);

    expect(result.success).toBe(true);
    expect(deps.runRuntimeManager.resumeRun).toHaveBeenCalledWith(
      'session-boot', runId, checkpointId, 'recovery', undefined,
    );

    const resumed = resumeEvents.find((e) => e.type === 'run.resumed');
    expect(resumed).toBeDefined();
    expect(resumed!.payload).toEqual(
      expect.objectContaining({ runId, checkpointId }),
    );
  });
});

describe('shouldSuggestWakeLock', () => {
  it('returns false for no metadata', () => {
    expect(shouldSuggestWakeLock()).toBe(false);
    expect(shouldSuggestWakeLock(undefined)).toBe(false);
  });

  it('returns true when requiresLongRunning is true', () => {
    expect(shouldSuggestWakeLock({ requiresLongRunning: true })).toBe(true);
  });

  it('returns true when estimatedDuration exceeds threshold', () => {
    expect(shouldSuggestWakeLock({ estimatedDuration: 120_000 })).toBe(true);
  });

  it('returns false when estimatedDuration is below threshold', () => {
    expect(shouldSuggestWakeLock({ estimatedDuration: 30_000 })).toBe(false);
  });

  it('respects custom threshold', () => {
    expect(shouldSuggestWakeLock({ estimatedDuration: 5_000 }, 3_000)).toBe(true);
    expect(shouldSuggestWakeLock({ estimatedDuration: 5_000 }, 10_000)).toBe(false);
  });
});
