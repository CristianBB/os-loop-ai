import { describe, it, expect, beforeEach } from 'vitest';
import type {
  UUIDv7,
  IsoDateString,
  ScheduledTask,
  ScheduledRun,
  ScheduledRunStatus,
  RuntimeEvent,
} from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { reconcile } from '@/lib/scheduler/engine/scheduler-reconciler';
import type { ReconcilerDeps } from '@/lib/scheduler/engine/scheduler-reconciler';
import { InMemoryRepository } from '@/lib/db/repositories/in-memory/in-memory-repository';
import type {
  ScheduledTaskRepository,
  ScheduledRunRepository,
} from '@/lib/db/repositories/interfaces';

class InMemoryScheduledTaskRepository
  extends InMemoryRepository<ScheduledTask>
  implements ScheduledTaskRepository
{
  async getEnabled(): Promise<ScheduledTask[]> {
    return [...this.store.values()].filter((t) => t.enabled);
  }
  async getDueBy(timestamp: IsoDateString): Promise<ScheduledTask[]> {
    return [...this.store.values()].filter(
      (t) => t.enabled && t.nextRunAt !== null && t.nextRunAt <= timestamp,
    );
  }
}

class InMemoryScheduledRunRepository
  extends InMemoryRepository<ScheduledRun>
  implements ScheduledRunRepository
{
  async getByTaskId(taskId: UUIDv7): Promise<ScheduledRun[]> {
    return [...this.store.values()].filter((r) => r.taskId === taskId);
  }
  async getByStatus(status: ScheduledRunStatus): Promise<ScheduledRun[]> {
    return [...this.store.values()].filter((r) => r.status === status);
  }
}

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;

// "now" is 5 minutes after the base time
const BASE_TIME = '2026-03-26T10:00:00.000Z';
const NOW = '2026-03-26T10:05:00.000Z';
const tsGen = () => NOW as IsoDateString;

function makeTask(overrides: Partial<ScheduledTask>): ScheduledTask {
  return {
    id: idGen(),
    name: 'Test Task',
    description: 'A test task',
    schedule: { type: 'interval', intervalMs: 60_000, cronExpression: null, scheduledAt: null },
    enabled: true,
    lastRunId: null,
    nextRunAt: BASE_TIME as IsoDateString,
    missedRunPolicy: 'catch_up',
    retryPolicy: null,
    executionMode: 'local',
    systemToolScope: null,
    createdAt: BASE_TIME as IsoDateString,
    updatedAt: BASE_TIME as IsoDateString,
    ...overrides,
  };
}

describe('Scheduler Catchup After Reload Integration', () => {
  let taskRepo: InMemoryScheduledTaskRepository;
  let runRepo: InMemoryScheduledRunRepository;
  let events: RuntimeEvent[];
  let executedRuns: Array<{ taskId: UUIDv7; runId: UUIDv7 }>;

  beforeEach(() => {
    counter = 0;
    taskRepo = new InMemoryScheduledTaskRepository();
    runRepo = new InMemoryScheduledRunRepository();
    events = [];
    executedRuns = [];
  });

  function makeDeps(): ReconcilerDeps {
    const eventBus = createRuntimeEventBus({ idGen, tsGen });
    eventBus.subscribeAll((e) => events.push(e));

    return {
      taskRepo,
      runRepo,
      executeScheduledRun: async (task, run) => {
        executedRuns.push({ taskId: task.id, runId: run.id });
      },
      eventBus,
      idGen,
      tsGen,
    };
  }

  it('catch_up policy creates runs for each missed interval', async () => {
    const task = makeTask({ missedRunPolicy: 'catch_up' });
    await taskRepo.put(task);

    const result = await reconcile(makeDeps());

    // 5 minutes / 1 minute interval = 5 missed runs
    expect(result.ran).toBe(5);
    expect(executedRuns).toHaveLength(5);

    // Verify task_triggered events
    const triggered = events.filter((e) => e.type === 'scheduler.task_triggered');
    expect(triggered).toHaveLength(5);

    // Verify catchup event
    const catchup = events.filter((e) => e.type === 'scheduler.task_catchup_executed');
    expect(catchup).toHaveLength(1);
    expect(catchup[0].payload.missedRunCount).toBe(5);

    // Verify nextRunAt was advanced past "now"
    const updated = await taskRepo.get(task.id);
    expect(updated).toBeDefined();
    expect(updated!.nextRunAt).not.toBeNull();
    expect(updated!.nextRunAt! > NOW).toBe(true);
  });

  it('skip policy creates no runs, advances nextRunAt', async () => {
    const task = makeTask({ missedRunPolicy: 'skip' });
    await taskRepo.put(task);

    const result = await reconcile(makeDeps());

    expect(result.ran).toBe(0);
    expect(executedRuns).toHaveLength(0);

    // nextRunAt should be advanced past now
    const updated = await taskRepo.get(task.id);
    expect(updated!.nextRunAt).not.toBeNull();
    expect(updated!.nextRunAt! > NOW).toBe(true);
  });

  it('replay policy creates exactly 1 run', async () => {
    const task = makeTask({ missedRunPolicy: 'replay' });
    await taskRepo.put(task);

    const result = await reconcile(makeDeps());

    expect(result.ran).toBe(1);
    expect(executedRuns).toHaveLength(1);

    const triggered = events.filter((e) => e.type === 'scheduler.task_triggered');
    expect(triggered).toHaveLength(1);

    // No catchup event for replay (only emitted for catch_up with multiple runs)
    const catchup = events.filter((e) => e.type === 'scheduler.task_catchup_executed');
    expect(catchup).toHaveLength(0);
  });

  it('disabled tasks are not reconciled', async () => {
    const task = makeTask({ enabled: false });
    await taskRepo.put(task);

    const result = await reconcile(makeDeps());

    expect(result.ran).toBe(0);
    expect(executedRuns).toHaveLength(0);
  });
});
