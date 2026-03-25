import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  createRunRuntimeManager,
  type RunRuntimeManager,
  type RunChangeCallback,
} from '@/lib/runtime/run-runtime-manager';
import { createRuntimeEventBus, type RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { StubAgentRunRepository, makeSequentialIdGen, makeTimestampGen } from './runtime-test-helpers';
import type {
  UUIDv7,
  IsoDateString,
  RuntimeEvent,
  RuntimeEventType,
  RuntimeEventOf,
  CheckpointPhase,
  RunCheckpoint,
} from '@/types';
import type { ChatRuntimeRunner, ChatRuntimeRunInput, ChatRuntimeResumeInput } from '@/lib/runtime/chat-runtime-runner';
import type { RunCheckpointRepository } from '@/lib/db/repositories/interfaces';

// ─── Stub RunCheckpointRepository ───

class StubRunCheckpointRepository implements RunCheckpointRepository {
  private store = new Map<string, RunCheckpoint>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: RunCheckpoint) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: RunCheckpoint[]) { return Promise.all(entities.map(e => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByRunId(runId: UUIDv7) { return [...this.store.values()].filter(c => c.runId === runId); }
  async getLatestByRunId(runId: UUIDv7) {
    const items = [...this.store.values()].filter(c => c.runId === runId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return items.length > 0 ? items[items.length - 1] : undefined;
  }
  async getBySessionId(sessionId: UUIDv7) { return [...this.store.values()].filter(c => c.sessionId === sessionId); }
  async getByPhase(phase: CheckpointPhase) { return [...this.store.values()].filter(c => c.phase === phase); }
  async deleteByRunId(runId: UUIDv7) {
    for (const [k, v] of this.store) {
      if (v.runId === runId) this.store.delete(k);
    }
  }
}

// ─── Helper to create events ───

function makeEvent<T extends RuntimeEventType>(
  type: T,
  runId: UUIDv7,
  payload: RuntimeEventOf<T>['payload'],
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): RuntimeEventOf<T> {
  return {
    eventId: idGen(),
    runId,
    timestamp: tsGen(),
    type,
    payload,
  };
}

describe('RunRuntimeManager', () => {
  let manager: RunRuntimeManager;
  let eventBus: RuntimeEventBus;
  let runRepo: StubAgentRunRepository;
  let checkpointRepo: StubRunCheckpointRepository;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;
  let runnerCalls: ChatRuntimeRunInput[];
  let resumeCalls: ChatRuntimeResumeInput[];
  let runnerResolvers: Array<() => void>;
  let stubRunner: ChatRuntimeRunner;

  const sessionId = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;
  const runId = '01942e8f-8e3a-7000-8000-000000000200' as UUIDv7;

  beforeEach(() => {
    idGen = makeSequentialIdGen();
    tsGen = makeTimestampGen();
    runRepo = new StubAgentRunRepository();
    checkpointRepo = new StubRunCheckpointRepository();
    eventBus = createRuntimeEventBus({ idGen, tsGen });

    runnerCalls = [];
    resumeCalls = [];
    runnerResolvers = [];
    stubRunner = {
      run(input: ChatRuntimeRunInput): Promise<void> {
        runnerCalls.push(input);
        return new Promise<void>((resolve) => {
          runnerResolvers.push(resolve);
        });
      },
      resumeFromCheckpoint(input: ChatRuntimeResumeInput): Promise<void> {
        resumeCalls.push(input);
        return new Promise<void>((resolve) => {
          runnerResolvers.push(resolve);
        });
      },
    };

    manager = createRunRuntimeManager({
      runtimeRunner: stubRunner,
      eventBus,
      runRepo,
      checkpointRepo,
      idGen,
      tsGen,
    });
  });

  afterEach(() => {
    manager.dispose();
  });

  it('starts a run and tracks it by session', async () => {
    await manager.startRun(sessionId, 'Hello');

    expect(runnerCalls).toHaveLength(1);
    expect(runnerCalls[0].sessionId).toBe(sessionId);
    expect(runnerCalls[0].userMessage).toBe('Hello');
    expect(runnerCalls[0].abortSignal).toBeDefined();

    const handle = manager.getActiveRun(sessionId);
    expect(handle).not.toBeNull();
    expect(handle!.sessionId).toBe(sessionId);
    expect(handle!.status).toBe('queued');
  });

  it('assigns runId from run.created event', async () => {
    await manager.startRun(sessionId, 'Hello');

    // Simulate run.created event
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    const handle = manager.getActiveRun(sessionId);
    expect(handle!.runId).toBe(runId);

    const byId = manager.getActiveRunById(runId);
    expect(byId).toBe(handle);
  });

  it('buffers events into the handle', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    eventBus.emit(makeEvent('assistant.message.started', runId, { messageId: 'msg1' }, idGen, tsGen));
    eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'msg1', content: 'Hi ' }, idGen, tsGen));
    eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'msg1', content: 'there' }, idGen, tsGen));

    const handle = manager.getActiveRun(sessionId);
    // run.created + message.started + 2 deltas = 4 events
    expect(handle!.eventBuffer).toHaveLength(4);
    expect(handle!.pendingAssistantText).toBe('Hi there');
  });

  it('clears pendingAssistantText on message.completed', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));
    eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'msg1', content: 'text' }, idGen, tsGen));
    eventBus.emit(makeEvent('assistant.message.completed', runId, { messageId: 'msg1', finalContent: 'text' }, idGen, tsGen));

    const handle = manager.getActiveRun(sessionId);
    expect(handle!.pendingAssistantText).toBe('');
  });

  it('updates status based on tool events', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    const handle = manager.getActiveRun(sessionId);
    expect(handle!.status).toBe('running');

    eventBus.emit(makeEvent('tool.started', runId, { toolId: 't1', toolName: 'test', args: {} }, idGen, tsGen));
    expect(handle!.status).toBe('waiting_tool');

    eventBus.emit(makeEvent('tool.completed', runId, { toolId: 't1', result: null, duration: 100 }, idGen, tsGen));
    expect(handle!.status).toBe('running');
  });

  it('updates status to waiting_approval on run.paused', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    eventBus.emit(makeEvent('run.paused', runId, { runId, reason: 'needs approval' }, idGen, tsGen));

    const handle = manager.getActiveRun(sessionId);
    expect(handle!.status).toBe('waiting_approval');
  });

  it('moves handle to completed on run.completed and cleans up checkpoints', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    // Seed a checkpoint
    await checkpointRepo.put({
      id: idGen(),
      runId,
      sessionId,
      phase: 'pre_llm_call',
      iteration: 0,
      lastUserMessageId: null,
      lastAssistantMessageId: null,
      pendingToolCalls: [],
      completedToolResults: [],
      completedToolCallIds: [],
      accumulatedRunMessages: [],
      systemPrompt: '',
      activeObjective: '',
      createdAt: tsGen(),
    });
    expect(await checkpointRepo.getByRunId(runId)).toHaveLength(1);

    eventBus.emit(makeEvent('run.completed', runId, { summary: 'done', toolCallsExecuted: 0, duration: 100 }, idGen, tsGen));

    // Handle is no longer in active map
    expect(manager.getActiveRun(sessionId)).toBeNull();

    // But is still accessible by runId (recently completed)
    const completed = manager.getActiveRunById(runId);
    expect(completed).not.toBeNull();
    expect(completed!.status).toBe('completed');

    // Checkpoints should be cleaned up (fire-and-forget, so wait a tick)
    await vi.waitFor(async () => {
      expect(await checkpointRepo.getByRunId(runId)).toHaveLength(0);
    });
  });

  it('keeps checkpoints for interrupted runs', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    await checkpointRepo.put({
      id: idGen(),
      runId,
      sessionId,
      phase: 'pre_llm_call',
      iteration: 0,
      lastUserMessageId: null,
      lastAssistantMessageId: null,
      pendingToolCalls: [],
      completedToolResults: [],
      completedToolCallIds: [],
      accumulatedRunMessages: [],
      systemPrompt: '',
      activeObjective: '',
      createdAt: tsGen(),
    });

    eventBus.emit(makeEvent('run.interrupted', runId, { runId, reason: 'page reload', checkpointId: null }, idGen, tsGen));

    expect(manager.getActiveRun(sessionId)).toBeNull();
    expect(manager.getActiveRunById(runId)!.status).toBe('interrupted');

    // Checkpoints should still be there
    expect(await checkpointRepo.getByRunId(runId)).toHaveLength(1);
  });

  it('cancels a run via cancelRun', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    // Seed the run in repo
    await runRepo.put({
      id: runId,
      sessionId,
      trigger: 'user_message',
      status: 'running',
      startedAt: tsGen(),
      completedAt: null,
      toolCallsExecuted: 0,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    });

    await manager.cancelRun(runId);

    const handle = manager.getActiveRunById(runId);
    expect(handle!.status).toBe('cancelled');
    expect(manager.getActiveRun(sessionId)).toBeNull();

    const dbRun = await runRepo.get(runId);
    expect(dbRun!.status).toBe('cancelled');
    expect(dbRun!.error).toBe('Cancelled by user');
  });

  it('notifies change listeners on status changes', async () => {
    const changes: Array<{ sessionId: UUIDv7; handle: { status: string } | null }> = [];
    const cb: RunChangeCallback = (sid, handle) => {
      changes.push({ sessionId: sid, handle: handle ? { status: handle.status } : null });
    };

    manager.subscribeToRunChanges(cb);
    await manager.startRun(sessionId, 'Hello');

    // First notification: queued
    expect(changes).toHaveLength(1);
    expect(changes[0].handle!.status).toBe('queued');

    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));
    // Second: running (from run.created)
    expect(changes).toHaveLength(2);
    expect(changes[1].handle!.status).toBe('running');
  });

  it('does not notify for high-frequency delta events', async () => {
    const changes: unknown[] = [];
    manager.subscribeToRunChanges((_, handle) => changes.push(handle?.status));
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    const countBefore = changes.length;
    eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'm', content: 'a' }, idGen, tsGen));
    eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'm', content: 'b' }, idGen, tsGen));

    expect(changes.length).toBe(countBefore);
  });

  it('replays buffered events from cursor', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));
    eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'm', content: 'a' }, idGen, tsGen));
    eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'm', content: 'b' }, idGen, tsGen));

    const all = manager.replayBufferedEvents(runId, 0);
    expect(all).toHaveLength(3);

    const partial = manager.replayBufferedEvents(runId, 2);
    expect(partial).toHaveLength(1);
    expect(partial[0].type).toBe('assistant.message.delta');
  });

  it('returns empty array for unknown runId in replayBufferedEvents', () => {
    const result = manager.replayBufferedEvents('unknown' as UUIDv7, 0);
    expect(result).toHaveLength(0);
  });

  it('getAllActiveRuns returns all active handles', async () => {
    const session2 = '01942e8f-8e3a-7000-8000-000000000101' as UUIDv7;
    await manager.startRun(sessionId, 'Hello');
    await manager.startRun(session2, 'World');

    expect(manager.getAllActiveRuns()).toHaveLength(2);
  });

  it('cancels existing active run when starting a new one for the same session', async () => {
    await manager.startRun(sessionId, 'First');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    const firstHandle = manager.getActiveRun(sessionId);
    expect(firstHandle!.status).toBe('running');

    // Start another run for same session
    await manager.startRun(sessionId, 'Second');

    // First handle should have been cancelled
    expect(firstHandle!.status).toBe('cancelled');

    // New handle should be active
    const newHandle = manager.getActiveRun(sessionId);
    expect(newHandle).not.toBe(firstHandle);
    expect(newHandle!.status).toBe('queued');
  });

  it('unsubscribe works for change listeners', async () => {
    const changes: unknown[] = [];
    const unsub = manager.subscribeToRunChanges(() => changes.push(1));
    await manager.startRun(sessionId, 'Hello');
    expect(changes).toHaveLength(1);

    unsub();
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));
    expect(changes).toHaveLength(1); // no new notification
  });

  it('handles runner error before run.created', async () => {
    const failingRunner: ChatRuntimeRunner = {
      run(): Promise<void> {
        return Promise.reject(new Error('Runner failed'));
      },
      resumeFromCheckpoint(): Promise<void> {
        return Promise.reject(new Error('Runner failed'));
      },
    };

    const failManager = createRunRuntimeManager({
      runtimeRunner: failingRunner,
      eventBus,
      runRepo,
      checkpointRepo,
      idGen,
      tsGen,
    });

    await failManager.startRun(sessionId, 'Hello');

    // Wait for the rejection to be handled
    await vi.waitFor(() => {
      const handle = failManager.getActiveRun(sessionId);
      // If runner fails before run.created, the handle is removed from bySession
      expect(handle).toBeNull();
    });

    failManager.dispose();
  });

  it('dispose cleans up all state', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    manager.dispose();

    expect(manager.getActiveRun(sessionId)).toBeNull();
    expect(manager.getActiveRunById(runId)).toBeNull();
    expect(manager.getAllActiveRuns()).toHaveLength(0);
  });

  it('trims event buffer when it exceeds MAX_EVENT_BUFFER', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    // Emit 501 delta events (1 run.created + 501 = 502 > 500 threshold)
    for (let i = 0; i < 501; i++) {
      eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'm', content: 'x' }, idGen, tsGen));
    }

    const handle = manager.getActiveRun(sessionId);
    // After trimming, buffer should be <= 500
    expect(handle!.eventBuffer.length).toBeLessThanOrEqual(500);
  });

  it('resumeRun calls resumeFromCheckpoint on the runner', async () => {
    const interruptedRunId = '01942e8f-8e3a-7000-8000-000000000300' as UUIDv7;
    const checkpointId = '01942e8f-8e3a-7000-8000-000000000400' as UUIDv7;

    await manager.resumeRun(sessionId, interruptedRunId, checkpointId);

    expect(resumeCalls).toHaveLength(1);
    expect(resumeCalls[0].sessionId).toBe(sessionId);
    expect(resumeCalls[0].interruptedRunId).toBe(interruptedRunId);
    expect(resumeCalls[0].checkpointId).toBe(checkpointId);
    expect(resumeCalls[0].abortSignal).toBeDefined();

    const handle = manager.getActiveRun(sessionId);
    expect(handle).not.toBeNull();
    expect(handle!.status).toBe('queued');
  });

  it('retryRun creates a run with retriedFromRunId', async () => {
    const failedRunId = '01942e8f-8e3a-7000-8000-000000009999' as UUIDv7;
    await manager.retryRun(sessionId, failedRunId, 'What is the weather?');

    expect(runnerCalls).toHaveLength(1);
    expect(runnerCalls[0].sessionId).toBe(sessionId);
    expect(runnerCalls[0].userMessage).toBe('What is the weather?');
    expect(runnerCalls[0].retriedFromRunId).toBe(failedRunId);

    const handle = manager.getActiveRun(sessionId);
    expect(handle).not.toBeNull();
    expect(handle!.status).toBe('queued');
  });

  // ─── Hardening: dispose aborts active runs ───

  it('dispose aborts all in-flight runs via AbortController', async () => {
    let abortSignalReceived: AbortSignal | undefined;
    const captureAbortRunner: ChatRuntimeRunner = {
      run(input: ChatRuntimeRunInput): Promise<void> {
        abortSignalReceived = input.abortSignal;
        return new Promise(() => {}); // Never resolves — simulates long-running run
      },
      async resumeFromCheckpoint() {},
    };

    const disposableManager = createRunRuntimeManager({
      runtimeRunner: captureAbortRunner,
      eventBus,
      runRepo,
      checkpointRepo,
      idGen,
      tsGen,
    });

    await disposableManager.startRun(sessionId, 'Long running');

    expect(abortSignalReceived).toBeDefined();
    expect(abortSignalReceived!.aborted).toBe(false);

    disposableManager.dispose();

    // The abort signal must have been triggered
    expect(abortSignalReceived!.aborted).toBe(true);
  });

  // ─── Hardening: event buffer cursor survives eviction ───

  it('replayBufferedEvents adjusts cursor after buffer eviction', async () => {
    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    // Emit 502 total events (1 run.created + 501 deltas) to trigger eviction
    for (let i = 0; i < 501; i++) {
      eventBus.emit(makeEvent('assistant.message.delta', runId, { messageId: 'm', content: 'x' }, idGen, tsGen));
    }

    const handle = manager.getActiveRun(sessionId);
    expect(handle!.bufferEvictedCount).toBeGreaterThan(0);

    // A cursor at 0 (caller has seen nothing) should get all remaining events
    const fromStart = manager.replayBufferedEvents(runId, 0);
    expect(fromStart.length).toBe(handle!.eventBuffer.length);

    // A cursor at a position inside the remaining window should return a subset
    const totalSeen = handle!.bufferEvictedCount + 10;
    const partial = manager.replayBufferedEvents(runId, totalSeen);
    expect(partial.length).toBe(handle!.eventBuffer.length - 10);
  });

  // ─── Hardening: manager processes events independently of hooks ───

  it('continues processing events after listener unsubscribe (simulates hook unmount)', async () => {
    // Subscribe then immediately unsubscribe (simulates a React hook cleanup)
    const changes: string[] = [];
    const unsub = manager.subscribeToRunChanges((_, handle) => {
      changes.push(handle?.status ?? 'null');
    });

    await manager.startRun(sessionId, 'Hello');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    // Unsubscribe — simulates the hook's useEffect cleanup on unmount
    unsub();
    changes.length = 0;

    // Events should still be buffered in the handle even though no listener exists
    eventBus.emit(makeEvent('tool.started', runId, { toolId: 't1', toolName: 'test', args: {} }, idGen, tsGen));
    eventBus.emit(makeEvent('tool.completed', runId, { toolId: 't1', result: null, duration: 100 }, idGen, tsGen));

    // No listener notifications (hook is unmounted)
    expect(changes).toHaveLength(0);

    // But the handle still has the events and correct status
    const handle = manager.getActiveRun(sessionId);
    expect(handle!.status).toBe('running');
    expect(handle!.eventBuffer.length).toBeGreaterThanOrEqual(3); // created + tool.started + tool.completed

    // A new subscriber (simulates re-mount) can reattach
    const reattachChanges: string[] = [];
    manager.subscribeToRunChanges((_, h) => {
      reattachChanges.push(h?.status ?? 'null');
    });

    eventBus.emit(makeEvent('run.completed', runId, { summary: 'done', toolCallsExecuted: 1, duration: 100 }, idGen, tsGen));
    expect(reattachChanges).toContain('null'); // null = handle moved to completed
  });

  it('resumeRun cancels existing active run for the same session', async () => {
    await manager.startRun(sessionId, 'First');
    eventBus.emit(makeEvent('run.created', runId, { sessionId, trigger: 'user_message' }, idGen, tsGen));

    const firstHandle = manager.getActiveRun(sessionId);
    expect(firstHandle!.status).toBe('running');

    const interruptedRunId = '01942e8f-8e3a-7000-8000-000000000300' as UUIDv7;
    const checkpointId = '01942e8f-8e3a-7000-8000-000000000400' as UUIDv7;
    await manager.resumeRun(sessionId, interruptedRunId, checkpointId);

    expect(firstHandle!.status).toBe('cancelled');

    const newHandle = manager.getActiveRun(sessionId);
    expect(newHandle).not.toBe(firstHandle);
  });
});
