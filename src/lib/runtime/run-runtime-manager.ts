import type {
  UUIDv7,
  IsoDateString,
  RunStatus,
  RunTrigger,
  RuntimeEvent,
} from '@/types';
import type { AgentRunRepository } from '@/lib/db/repositories/interfaces';
import type { RunCheckpointRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { ChatRuntimeRunner } from './chat-runtime-runner';

// --- Terminal statuses: once a run reaches one, it is considered done ---

const TERMINAL_STATUSES: ReadonlySet<RunStatus> = new Set([
  'completed',
  'failed',
  'interrupted',
  'cancelled',
]);

// --- Public types ---

export interface ActiveRunHandle {
  readonly runId: UUIDv7;
  readonly sessionId: UUIDv7;
  status: RunStatus;
  readonly abortController: AbortController;
  eventBuffer: RuntimeEvent[];
  /** Number of events evicted from the front of the buffer (for cursor math). */
  bufferEvictedCount: number;
  pendingAssistantText: string;
}

export type RunChangeCallback = (
  sessionId: UUIDv7,
  handle: ActiveRunHandle | null,
) => void;

export interface RunRuntimeManager {
  startRun(sessionId: UUIDv7, userMessage: string): Promise<UUIDv7>;
  resumeRun(sessionId: UUIDv7, interruptedRunId: UUIDv7, checkpointId: UUIDv7, trigger?: RunTrigger, bypassApprovalToolCallIds?: Set<string>, deniedToolCallIds?: Set<string>): Promise<UUIDv7>;
  retryRun(sessionId: UUIDv7, failedRunId: UUIDv7, lastUserMessage: string): Promise<UUIDv7>;
  getActiveRun(sessionId: UUIDv7): ActiveRunHandle | null;
  getActiveRunById(runId: UUIDv7): ActiveRunHandle | null;
  getAllActiveRuns(): ActiveRunHandle[];
  cancelRun(runId: UUIDv7): Promise<void>;
  subscribeToRunChanges(callback: RunChangeCallback): () => void;
  replayBufferedEvents(runId: UUIDv7, fromCursor: number): RuntimeEvent[];
  dispose(): void;
}

// --- Dependencies ---

export interface RunRuntimeManagerDeps {
  runtimeRunner: ChatRuntimeRunner;
  eventBus: RuntimeEventBus;
  runRepo: AgentRunRepository;
  checkpointRepo: RunCheckpointRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

// --- Max buffered events per run ---

const MAX_EVENT_BUFFER = 500;

// --- How long to keep completed handles for late reattachment (ms) ---

const COMPLETED_HANDLE_TTL_MS = 30_000;

const MAX_RECENTLY_COMPLETED = 100;

// --- Implementation ---

export function createRunRuntimeManager(deps: RunRuntimeManagerDeps): RunRuntimeManager {
  const {
    runtimeRunner,
    eventBus,
    runRepo,
    checkpointRepo,
  } = deps;

  // Active runs keyed by sessionId (one active run per session)
  const bySession = new Map<UUIDv7, ActiveRunHandle>();
  // Secondary index by runId
  const byRunId = new Map<UUIDv7, ActiveRunHandle>();
  // Recently completed handles kept briefly for late reattachment
  const recentlyCompleted = new Map<UUIDv7, ActiveRunHandle>();
  const completedTimers = new Map<UUIDv7, ReturnType<typeof setTimeout>>();

  // Subscribers
  const changeListeners = new Set<RunChangeCallback>();

  function notifyListeners(sessionId: UUIDv7, handle: ActiveRunHandle | null): void {
    for (const listener of changeListeners) {
      try {
        listener(sessionId, handle);
      } catch {
        // Listener errors must not break the manager
      }
    }
  }

  function moveToCompleted(handle: ActiveRunHandle): void {
    bySession.delete(handle.sessionId);
    byRunId.delete(handle.runId);
    recentlyCompleted.set(handle.runId, handle);

    // Evict oldest if over cap
    if (recentlyCompleted.size > MAX_RECENTLY_COMPLETED) {
      const oldestKey = recentlyCompleted.keys().next().value;
      if (oldestKey) {
        recentlyCompleted.delete(oldestKey);
        const oldTimer = completedTimers.get(oldestKey);
        if (oldTimer) {
          clearTimeout(oldTimer);
          completedTimers.delete(oldestKey);
        }
      }
    }

    const timer = setTimeout(() => {
      recentlyCompleted.delete(handle.runId);
      completedTimers.delete(handle.runId);
    }, COMPLETED_HANDLE_TTL_MS);
    completedTimers.set(handle.runId, timer);

    notifyListeners(handle.sessionId, null);
  }

  function cleanupCheckpoints(runId: UUIDv7): void {
    void checkpointRepo.deleteByRunId(runId);
  }

  // Global event listener: route events to the correct handle's buffer
  const unsubscribeEventBus = eventBus.subscribeAll((event: RuntimeEvent) => {
    const handle = byRunId.get(event.runId) ?? recentlyCompleted.get(event.runId);
    if (!handle) return;

    // Buffer the event, tracking eviction offset for cursor math
    if (handle.eventBuffer.length >= MAX_EVENT_BUFFER) {
      const evictCount = Math.floor(MAX_EVENT_BUFFER / 2);
      handle.eventBuffer = handle.eventBuffer.slice(evictCount);
      handle.bufferEvictedCount += evictCount;
    }
    handle.eventBuffer.push(event);

    // Update handle state based on event type
    switch (event.type) {
      case 'run.created':
        handle.status = 'running';
        break;
      case 'assistant.message.delta':
        handle.pendingAssistantText += (event.payload as { content: string }).content;
        break;
      case 'assistant.message.completed':
        handle.pendingAssistantText = '';
        break;
      case 'tool.started':
        handle.status = 'waiting_tool';
        break;
      case 'tool.completed':
      case 'tool.failed':
        handle.status = 'running';
        break;
      case 'run.paused':
        handle.status = 'waiting_approval';
        break;
      case 'run.completed':
        handle.status = 'completed';
        moveToCompleted(handle);
        cleanupCheckpoints(handle.runId);
        break;
      case 'run.failed':
        handle.status = 'failed';
        moveToCompleted(handle);
        cleanupCheckpoints(handle.runId);
        break;
      case 'run.interrupted':
        handle.status = 'interrupted';
        moveToCompleted(handle);
        // Keep checkpoints for interrupted runs (recovery needs them)
        break;
      case 'run.cancelled':
        handle.status = 'cancelled';
        moveToCompleted(handle);
        cleanupCheckpoints(handle.runId);
        break;
    }

    // Notify for status changes (skip high-frequency delta events)
    if (event.type !== 'assistant.message.delta' && event.type !== 'thinking.started' && event.type !== 'thinking.completed') {
      notifyListeners(handle.sessionId, handle);
    }
  });

  return {
    async startRun(sessionId: UUIDv7, userMessage: string): Promise<UUIDv7> {
      // If there's already an active run for this session, cancel it first
      const existing = bySession.get(sessionId);
      if (existing && !TERMINAL_STATUSES.has(existing.status)) {
        existing.abortController.abort();
        existing.status = 'cancelled';
        moveToCompleted(existing);
      }

      // Pre-generate a runId so the handle can track it before the event arrives
      // The actual runId is generated inside executeRun, but we can track via the event
      const abortController = new AbortController();
      const handle: ActiveRunHandle = {
        runId: '' as UUIDv7, // Will be set when run.created event arrives
        sessionId,
        status: 'queued',
        abortController,
        eventBuffer: [],
        bufferEvictedCount: 0,
        pendingAssistantText: '',
      };

      // We can't know the runId until run.created fires, so use a temporary sentinel
      bySession.set(sessionId, handle);

      // Subscribe to catch the run.created event that gives us the actual runId
      const captureRunId = eventBus.subscribe('run.created', (event) => {
        if ((event.payload as { sessionId: string }).sessionId === sessionId && handle.runId === ('' as UUIDv7)) {
          // Assign the real runId
          (handle as { runId: UUIDv7 }).runId = event.runId;
          byRunId.set(event.runId, handle);
          captureRunId(); // Unsubscribe
        }
      });

      // Fire the runner (fire-and-forget; the promise is tracked internally)
      const runPromise = runtimeRunner.run({
        sessionId,
        userMessage,
        abortSignal: abortController.signal,
      }).catch((error) => {
        const errorMsg = error instanceof Error ? error.message : String(error);
        // If the run errored before emitting run.created, clean up
        if (handle.runId === ('' as UUIDv7)) {
          captureRunId(); // Unsubscribe
          bySession.delete(sessionId);
        }
        handle.status = 'failed';
        notifyListeners(sessionId, handle);
        // Re-throw isn't needed; error is captured
        void errorMsg;
      });

      // Store promise reference on handle for testing (not exposed in interface)
      (handle as unknown as Record<string, unknown>)._promise = runPromise;

      notifyListeners(sessionId, handle);

      // Return a placeholder; the actual runId comes from run.created
      return handle.runId;
    },

    async resumeRun(sessionId: UUIDv7, interruptedRunId: UUIDv7, checkpointId: UUIDv7, trigger?: RunTrigger, bypassApprovalToolCallIds?: Set<string>, deniedToolCallIds?: Set<string>): Promise<UUIDv7> {
      // If there's already an active run for this session, cancel it first
      const existing = bySession.get(sessionId);
      if (existing && !TERMINAL_STATUSES.has(existing.status)) {
        existing.abortController.abort();
        existing.status = 'cancelled';
        moveToCompleted(existing);
      }

      const abortController = new AbortController();
      const handle: ActiveRunHandle = {
        runId: '' as UUIDv7,
        sessionId,
        status: 'queued',
        abortController,
        eventBuffer: [],
        bufferEvictedCount: 0,
        pendingAssistantText: '',
      };

      bySession.set(sessionId, handle);

      const captureRunId = eventBus.subscribe('run.created', (event) => {
        if ((event.payload as { sessionId: string }).sessionId === sessionId && handle.runId === ('' as UUIDv7)) {
          (handle as { runId: UUIDv7 }).runId = event.runId;
          byRunId.set(event.runId, handle);
          captureRunId();
        }
      });

      const runPromise = runtimeRunner.resumeFromCheckpoint({
        sessionId,
        interruptedRunId,
        checkpointId,
        abortSignal: abortController.signal,
        trigger,
        bypassApprovalToolCallIds,
        deniedToolCallIds,
      }).catch((error) => {
        const errorMsg = error instanceof Error ? error.message : String(error);
        if (handle.runId === ('' as UUIDv7)) {
          captureRunId();
          bySession.delete(sessionId);
        }
        handle.status = 'failed';
        notifyListeners(sessionId, handle);
        void errorMsg;
      });

      (handle as unknown as Record<string, unknown>)._promise = runPromise;

      notifyListeners(sessionId, handle);
      return handle.runId;
    },

    async retryRun(sessionId: UUIDv7, failedRunId: UUIDv7, lastUserMessage: string): Promise<UUIDv7> {
      // If there's already an active run for this session, cancel it first
      const existing = bySession.get(sessionId);
      if (existing && !TERMINAL_STATUSES.has(existing.status)) {
        existing.abortController.abort();
        existing.status = 'cancelled';
        moveToCompleted(existing);
      }

      const abortController = new AbortController();
      const handle: ActiveRunHandle = {
        runId: '' as UUIDv7,
        sessionId,
        status: 'queued',
        abortController,
        eventBuffer: [],
        bufferEvictedCount: 0,
        pendingAssistantText: '',
      };

      bySession.set(sessionId, handle);

      const captureRunId = eventBus.subscribe('run.created', (event) => {
        if ((event.payload as { sessionId: string }).sessionId === sessionId && handle.runId === ('' as UUIDv7)) {
          (handle as { runId: UUIDv7 }).runId = event.runId;
          byRunId.set(event.runId, handle);
          captureRunId();
        }
      });

      const runPromise = runtimeRunner.run({
        sessionId,
        userMessage: lastUserMessage,
        abortSignal: abortController.signal,
        retriedFromRunId: failedRunId,
      }).catch((error) => {
        const errorMsg = error instanceof Error ? error.message : String(error);
        if (handle.runId === ('' as UUIDv7)) {
          captureRunId();
          bySession.delete(sessionId);
        }
        handle.status = 'failed';
        notifyListeners(sessionId, handle);
        void errorMsg;
      });

      (handle as unknown as Record<string, unknown>)._promise = runPromise;

      notifyListeners(sessionId, handle);
      return handle.runId;
    },

    getActiveRun(sessionId: UUIDv7): ActiveRunHandle | null {
      return bySession.get(sessionId) ?? null;
    },

    getActiveRunById(runId: UUIDv7): ActiveRunHandle | null {
      return byRunId.get(runId) ?? recentlyCompleted.get(runId) ?? null;
    },

    getAllActiveRuns(): ActiveRunHandle[] {
      return [...bySession.values()];
    },

    async cancelRun(runId: UUIDv7): Promise<void> {
      const handle = byRunId.get(runId);
      if (!handle) return;

      handle.abortController.abort();

      // Update the DB record
      const run = await runRepo.get(runId);
      if (run && !TERMINAL_STATUSES.has(run.status)) {
        await runRepo.put({
          ...run,
          status: 'cancelled',
          error: 'Cancelled by user',
          completedAt: deps.tsGen(),
        });
      }

      handle.status = 'cancelled';
      moveToCompleted(handle);
      cleanupCheckpoints(runId);
    },

    subscribeToRunChanges(callback: RunChangeCallback): () => void {
      changeListeners.add(callback);
      return () => { changeListeners.delete(callback); };
    },

    replayBufferedEvents(runId: UUIDv7, fromCursor: number): RuntimeEvent[] {
      const handle = byRunId.get(runId) ?? recentlyCompleted.get(runId);
      if (!handle) return [];
      // Adjust cursor for events evicted from the front of the buffer
      const adjustedIndex = fromCursor - handle.bufferEvictedCount;
      if (adjustedIndex < 0) {
        // Caller is behind the eviction window — return all remaining events
        return [...handle.eventBuffer];
      }
      return handle.eventBuffer.slice(adjustedIndex);
    },

    dispose(): void {
      unsubscribeEventBus();
      // Persist interrupted status for all in-flight runs before clearing
      for (const handle of bySession.values()) {
        if (!TERMINAL_STATUSES.has(handle.status)) {
          handle.abortController.abort();
          if (handle.runId !== ('' as UUIDv7)) {
            // Fire-and-forget: persist to DB so recovery service finds them
            runRepo.get(handle.runId).then(run => {
              if (run && !TERMINAL_STATUSES.has(run.status)) {
                return runRepo.put({
                  ...run,
                  status: 'interrupted',
                  error: 'Run interrupted by runtime dispose',
                  completedAt: deps.tsGen(),
                });
              }
            }).catch(() => {});
          }
        }
      }
      changeListeners.clear();
      for (const timer of completedTimers.values()) {
        clearTimeout(timer);
      }
      completedTimers.clear();
      bySession.clear();
      byRunId.clear();
      recentlyCompleted.clear();
    },
  };
}
