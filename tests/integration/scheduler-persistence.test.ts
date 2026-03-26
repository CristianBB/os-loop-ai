import { describe, it, expect, beforeEach } from 'vitest';
import type {
  UUIDv7,
  IsoDateString,
  ScheduledTask,
  ScheduledRun,
  ScheduledRunStatus,
} from '@/types';
import { createSchedulerStore } from '@/stores/scheduler-store';
import { InMemoryRepository } from '@/lib/db/repositories/in-memory/in-memory-repository';
import type {
  ScheduledTaskRepository,
  ScheduledRunRepository,
} from '@/lib/db/repositories/interfaces';

// --- In-memory repos ---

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
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

describe('Scheduler Persistence Integration', () => {
  let taskRepo: InMemoryScheduledTaskRepository;
  let runRepo: InMemoryScheduledRunRepository;
  const executeScheduledRun = async () => {};

  beforeEach(() => {
    counter = 0;
    taskRepo = new InMemoryScheduledTaskRepository();
    runRepo = new InMemoryScheduledRunRepository();
  });

  function makeStore() {
    return createSchedulerStore({
      taskRepo,
      runRepo,
      executeScheduledRun,
      idGen,
      tsGen,
    });
  }

  it('created task survives store recreation from same repos', async () => {
    const store1 = makeStore();

    // Create a scheduled task
    const taskId = await store1.getState().createTask({
      name: 'Daily Backup',
      description: 'Run backup every 24 hours',
      schedule: {
        type: 'interval',
        intervalMs: 86_400_000,
        cronExpression: null,
        scheduledAt: null,
      },
      missedRunPolicy: 'replay',
      retryPolicy: {
        maxRetries: 3,
        backoffType: 'exponential',
        baseDelayMs: 1000,
        maxDelayMs: 30000,
      },
    });

    // Verify task is in store
    const state1 = store1.getState();
    expect(state1.tasks).toHaveLength(1);
    expect(state1.tasks[0]!.id).toBe(taskId);
    expect(state1.tasks[0]!.name).toBe('Daily Backup');
    expect(state1.tasks[0]!.enabled).toBe(true);
    expect(state1.tasks[0]!.schedule.type).toBe('interval');
    expect(state1.tasks[0]!.schedule.intervalMs).toBe(86_400_000);
    expect(state1.tasks[0]!.missedRunPolicy).toBe('replay');
    expect(state1.tasks[0]!.nextRunAt).not.toBeNull();

    // Create a new store from the same repos (simulating app restart)
    const store2 = makeStore();

    // Load tasks from repo
    await store2.getState().loadTasks();

    const state2 = store2.getState();
    expect(state2.tasks).toHaveLength(1);
    expect(state2.tasks[0]!.id).toBe(taskId);
    expect(state2.tasks[0]!.name).toBe('Daily Backup');
    expect(state2.tasks[0]!.description).toBe('Run backup every 24 hours');
    expect(state2.tasks[0]!.enabled).toBe(true);
    expect(state2.tasks[0]!.schedule).toEqual({
      type: 'interval',
      intervalMs: 86_400_000,
      cronExpression: null,
      scheduledAt: null,
    });
    expect(state2.tasks[0]!.missedRunPolicy).toBe('replay');
    expect(state2.tasks[0]!.retryPolicy).toEqual({
      maxRetries: 3,
      backoffType: 'exponential',
      baseDelayMs: 1000,
      maxDelayMs: 30000,
    });
  });

  it('multiple tasks persist and reload correctly', async () => {
    const store1 = makeStore();

    const id1 = await store1.getState().createTask({
      name: 'Task A',
      description: 'First task',
      schedule: { type: 'interval', intervalMs: 60_000, cronExpression: null, scheduledAt: null },
      missedRunPolicy: 'skip',
      retryPolicy: null,
    });

    const id2 = await store1.getState().createTask({
      name: 'Task B',
      description: 'Second task',
      schedule: { type: 'once', intervalMs: null, cronExpression: null, scheduledAt: '2026-04-01T12:00:00.000Z' as IsoDateString },
      missedRunPolicy: 'replay',
      retryPolicy: null,
    });

    expect(store1.getState().tasks).toHaveLength(2);

    // Recreate store
    const store2 = makeStore();
    await store2.getState().loadTasks();

    expect(store2.getState().tasks).toHaveLength(2);

    const taskA = store2.getState().tasks.find((t) => t.id === id1);
    const taskB = store2.getState().tasks.find((t) => t.id === id2);

    expect(taskA).toBeDefined();
    expect(taskA!.name).toBe('Task A');
    expect(taskA!.schedule.type).toBe('interval');

    expect(taskB).toBeDefined();
    expect(taskB!.name).toBe('Task B');
    expect(taskB!.schedule.type).toBe('once');
    expect(taskB!.schedule.scheduledAt).toBe('2026-04-01T12:00:00.000Z');
  });

  it('deleted task does not survive store recreation', async () => {
    const store1 = makeStore();

    const taskId = await store1.getState().createTask({
      name: 'Ephemeral Task',
      description: 'Will be deleted',
      schedule: { type: 'interval', intervalMs: 10_000, cronExpression: null, scheduledAt: null },
      missedRunPolicy: 'skip',
      retryPolicy: null,
    });

    expect(store1.getState().tasks).toHaveLength(1);

    await store1.getState().deleteTask(taskId);
    expect(store1.getState().tasks).toHaveLength(0);

    // Recreate store
    const store2 = makeStore();
    await store2.getState().loadTasks();
    expect(store2.getState().tasks).toHaveLength(0);
  });

  it('toggling enabled state persists across store recreation', async () => {
    const store1 = makeStore();

    const taskId = await store1.getState().createTask({
      name: 'Toggle Task',
      description: 'Test enable/disable persistence',
      schedule: { type: 'interval', intervalMs: 60_000, cronExpression: null, scheduledAt: null },
      missedRunPolicy: 'skip',
      retryPolicy: null,
    });

    expect(store1.getState().tasks[0]!.enabled).toBe(true);

    await store1.getState().toggleEnabled(taskId);
    expect(store1.getState().tasks[0]!.enabled).toBe(false);

    // Recreate store
    const store2 = makeStore();
    await store2.getState().loadTasks();
    expect(store2.getState().tasks[0]!.enabled).toBe(false);
  });
});
