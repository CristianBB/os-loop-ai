import type {
  ScheduledTask,
  ScheduledRun,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type {
  ScheduledTaskRepository,
  ScheduledRunRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';
import {
  computeNextRunAt,
  computeMissedRuns,
  computeRetryDelay,
  shouldRetry,
} from '../core/scheduler-service';

export interface ReconcilerDeps {
  taskRepo: ScheduledTaskRepository;
  runRepo: ScheduledRunRepository;
  executeScheduledRun: (task: ScheduledTask, run: ScheduledRun) => Promise<void>;
  eventBus?: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  policyEngine?: UnifiedPolicyEngine;
}

export interface RunCreationResult {
  taskId: UUIDv7;
  runId: UUIDv7;
  type: 'scheduled' | 'retry';
}

export interface ReconcileResult {
  ran: number;
  results: RunCreationResult[];
}

function addMs(timestamp: IsoDateString, ms: number): IsoDateString {
  return new Date(new Date(timestamp).getTime() + ms).toISOString() as IsoDateString;
}

/**
 * Advance nextRunAt past the current time for non-once schedules.
 */
function advanceNextRunAt(task: ScheduledTask, now: IsoDateString): IsoDateString | null {
  if (task.schedule.type === 'once') return null;

  let cursor = task.nextRunAt ?? now;
  let next = computeNextRunAt(task.schedule, cursor);

  // Keep advancing until we're past now
  while (next && next <= now) {
    cursor = next;
    next = computeNextRunAt(task.schedule, cursor);
  }

  return next;
}

function emitTaskTriggered(
  deps: ReconcilerDeps,
  task: ScheduledTask,
  run: ScheduledRun,
  triggerType: 'scheduled' | 'retry',
  scheduledAt: IsoDateString,
): void {
  if (!deps.eventBus) return;
  deps.eventBus.emit({
    eventId: deps.idGen(),
    runId: run.id,
    timestamp: deps.tsGen(),
    type: 'scheduler.task_triggered',
    payload: {
      taskId: task.id,
      taskName: task.name,
      runId: run.id,
      scheduledAt,
      triggerType,
    },
  });
}

function emitCatchupExecuted(
  deps: ReconcilerDeps,
  task: ScheduledTask,
  runIds: UUIDv7[],
  oldestMissedAt: IsoDateString,
): void {
  if (!deps.eventBus) return;
  deps.eventBus.emit({
    eventId: deps.idGen(),
    runId: runIds[0],
    timestamp: deps.tsGen(),
    type: 'scheduler.task_catchup_executed',
    payload: {
      taskId: task.id,
      taskName: task.name,
      missedRunCount: runIds.length,
      runIds,
      oldestMissedAt,
      policy: task.missedRunPolicy,
    },
  });
}

export async function reconcile(deps: ReconcilerDeps): Promise<ReconcileResult> {
  const { taskRepo, runRepo, executeScheduledRun, idGen, tsGen } = deps;
  const now = tsGen();
  const results: RunCreationResult[] = [];

  // Get all tasks that are due (nextRunAt <= now)
  const dueTasks = await taskRepo.getDueBy(now);
  const enabledDue = dueTasks.filter((t) => t.enabled);

  for (const task of enabledDue) {
    // Check for already-running runs
    const taskRuns = await runRepo.getByTaskId(task.id);
    const hasRunning = taskRuns.some((r) => r.status === 'running');
    if (hasRunning) continue;

    // Check for failed runs that need retry
    const failedRuns = taskRuns
      .filter((r) => r.status === 'failed')
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
    const lastFailed = failedRuns[0];

    if (lastFailed && shouldRetry(lastFailed, task.retryPolicy)) {
      const delay = computeRetryDelay(task.retryPolicy!, lastFailed.retryCount);
      const retryAt = addMs(lastFailed.completedAt!, delay);

      if (retryAt <= now) {
        const run: ScheduledRun = {
          id: idGen(),
          taskId: task.id,
          status: 'pending',
          startedAt: now,
          completedAt: null,
          error: null,
          retryCount: lastFailed.retryCount + 1,
        };
        await runRepo.put(run);
        await executeScheduledRun(task, run);
        results.push({ taskId: task.id, runId: run.id, type: 'retry' });

        emitTaskTriggered(deps, task, run, 'retry', now);

        // Advance nextRunAt
        const nextRunAt = advanceNextRunAt(task, now);
        await taskRepo.put({
          ...task,
          nextRunAt,
          lastRunId: run.id,
          updatedAt: now,
        });
        continue;
      }
    }

    // Policy check before execution
    if (deps.policyEngine) {
      const isHighFrequency = task.schedule.type === 'interval' &&
        task.schedule.intervalMs !== null &&
        task.schedule.intervalMs < 60_000;
      const usesSystemTools = task.systemToolScope?.usesSystemTools ?? false;
      const decision = deps.policyEngine.evaluate('scheduler.create_task', {
        userInitiated: false,
        taskFrequency: isHighFrequency ? 'high' : 'low',
        taskHasSideEffects: usesSystemTools || false,
        taskUsesSystemTools: usesSystemTools,
      });
      if (decision.outcome === 'deny') continue;
    }

    // Compute missed runs based on policy
    const intents = computeMissedRuns(task, now);
    const taskRunIds: UUIDv7[] = [];

    for (const intent of intents) {
      const run: ScheduledRun = {
        id: idGen(),
        taskId: task.id,
        status: 'pending',
        startedAt: now,
        completedAt: null,
        error: null,
        retryCount: 0,
      };
      await runRepo.put(run);
      await executeScheduledRun(task, run);
      results.push({ taskId: task.id, runId: run.id, type: 'scheduled' });
      taskRunIds.push(run.id);

      emitTaskTriggered(deps, task, run, 'scheduled', intent.scheduledAt);
    }

    // Emit catch-up event when multiple missed runs were executed
    if (taskRunIds.length > 1 && task.missedRunPolicy === 'catch_up') {
      emitCatchupExecuted(deps, task, taskRunIds, intents[0].scheduledAt);
    }

    // Advance nextRunAt or disable once-type tasks
    if (task.schedule.type === 'once') {
      await taskRepo.put({
        ...task,
        nextRunAt: null,
        enabled: false,
        lastRunId: results.at(-1)?.runId ?? task.lastRunId,
        updatedAt: now,
      });
    } else {
      const nextRunAt = advanceNextRunAt(task, now);
      await taskRepo.put({
        ...task,
        nextRunAt,
        lastRunId: results.at(-1)?.runId ?? task.lastRunId,
        updatedAt: now,
      });
    }
  }

  return { ran: results.length, results };
}

/**
 * Start a periodic reconciliation loop. Returns a cleanup function.
 */
export function startReconciliationLoop(
  deps: ReconcilerDeps,
  intervalMs = 15_000,
): () => void {
  let reconciling = false;

  async function tick() {
    if (reconciling) return;
    reconciling = true;
    try {
      await reconcile(deps);
    } finally {
      reconciling = false;
    }
  }

  // Run once immediately
  tick();

  const handle = setInterval(tick, intervalMs);

  // Reconcile on tab visibility change
  function onVisibilityChange() {
    if (typeof document !== 'undefined' && !document.hidden) {
      tick();
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return () => {
    clearInterval(handle);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}
