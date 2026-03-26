import { describe, it, expect, vi } from 'vitest';
import type { ScheduledTask, ScheduledRun, UUIDv7, IsoDateString } from '@/types';
import { reconcile } from '@/lib/scheduler/engine/scheduler-reconciler';
import type { ReconcilerDeps } from '@/lib/scheduler/engine/scheduler-reconciler';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  StubScheduledTaskRepository,
  StubScheduledRunRepository,
  makeScheduledTask,
  makeScheduledRun,
  makeIdGen,
  makeTsGen,
} from './scheduler-test-helpers';

function createDeps(overrides?: Partial<ReconcilerDeps>): ReconcilerDeps {
  return {
    taskRepo: new StubScheduledTaskRepository(),
    runRepo: new StubScheduledRunRepository(),
    executeScheduledRun: async () => {},
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
    ...overrides,
  };
}

function createStubEventBus(): RuntimeEventBus & { emit: ReturnType<typeof vi.fn> } {
  return {
    emit: vi.fn(),
    subscribe: vi.fn().mockReturnValue(() => {}),
    subscribeAll: vi.fn().mockReturnValue(() => {}),
  };
}

describe('scheduler-reconciler', () => {
  describe('reconcile', () => {
    it('creates runs for due enabled tasks', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
      });
      await taskRepo.put(task);

      // tsGen returns now = 2025-06-01T12:00:00.000Z (first call)
      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      expect(result.ran).toBe(1);
      expect(executedRuns).toHaveLength(1);
      expect(executedRuns[0].task.id).toBe(task.id);
    });

    it('skips disabled tasks', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: false,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
      });
      await taskRepo.put(task);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      expect(result.ran).toBe(0);
      expect(executedRuns).toHaveLength(0);
    });

    it('does not double-schedule tasks with running runs', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
      });
      await taskRepo.put(task);

      // Existing running run
      await runRepo.put(makeScheduledRun({
        taskId: task.id,
        status: 'running',
      }));

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      expect(result.ran).toBe(0);
    });

    it('applies catch_up policy creating multiple runs', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T09:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'catch_up',
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      // 09:00, 10:00, 11:00 = 3 runs missed before 12:00
      expect(result.ran).toBe(3);
      expect(executedRuns).toHaveLength(3);
    });

    it('applies skip policy creating zero runs but advancing nextRunAt', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T09:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'skip',
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      expect(result.ran).toBe(0);
      expect(executedRuns).toHaveLength(0);

      // nextRunAt should have been advanced past now
      const updated = await taskRepo.get(task.id);
      expect(updated).toBeDefined();
      expect(updated!.nextRunAt).not.toBeNull();
      expect(updated!.nextRunAt! > '2025-06-01T12:00:00.000Z').toBe(true);
    });

    it('retries failed runs when within policy limits', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
        retryPolicy: { maxRetries: 3, backoffType: 'fixed', baseDelayMs: 1000, maxDelayMs: 5000 },
      });
      await taskRepo.put(task);

      // A recent failed run
      const failedRun = makeScheduledRun({
        taskId: task.id,
        status: 'failed',
        retryCount: 1,
        completedAt: '2025-06-01T11:59:50.000Z' as IsoDateString,
        error: 'Connection timeout',
      });
      await runRepo.put(failedRun);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      expect(result.ran).toBe(1);
      expect(executedRuns).toHaveLength(1);
      expect(executedRuns[0].run.retryCount).toBe(2);
    });

    it('does not retry when maxRetries exceeded', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
        retryPolicy: { maxRetries: 2, backoffType: 'fixed', baseDelayMs: 1000, maxDelayMs: 5000 },
      });
      await taskRepo.put(task);

      const failedRun = makeScheduledRun({
        taskId: task.id,
        status: 'failed',
        retryCount: 2,
        completedAt: '2025-06-01T11:59:50.000Z' as IsoDateString,
        error: 'Connection timeout',
      });
      await runRepo.put(failedRun);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      // Should still create normal missed-run, not a retry
      expect(executedRuns.every((e) => e.run.retryCount === 0)).toBe(true);
    });

    it('advances nextRunAt after reconciliation', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);

      const deps = createDeps({
        taskRepo,
        runRepo,
      });

      await reconcile(deps);

      const updated = await taskRepo.get(task.id);
      expect(updated).toBeDefined();
      // nextRunAt should be advanced past now (2025-06-01T12:00:00.000Z)
      expect(updated!.nextRunAt! > '2025-06-01T12:00:00.000Z').toBe(true);
    });

    it('disables once-type tasks after execution', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T10:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
        schedule: {
          type: 'once',
          intervalMs: null,
          cronExpression: null,
          scheduledAt: '2025-06-01T10:00:00.000Z' as IsoDateString,
        },
      });
      await taskRepo.put(task);

      const deps = createDeps({ taskRepo, runRepo });
      await reconcile(deps);

      const updated = await taskRepo.get(task.id);
      expect(updated!.enabled).toBe(false);
      expect(updated!.nextRunAt).toBeNull();
    });
  });

  describe('events', () => {
    it('emits scheduler.task_triggered on run execution', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const eventBus = createStubEventBus();

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
      });
      await taskRepo.put(task);

      const deps = createDeps({ taskRepo, runRepo, eventBus });
      await reconcile(deps);

      const triggeredCalls = eventBus.emit.mock.calls.filter(
        (call: unknown[]) => (call[0] as { type: string }).type === 'scheduler.task_triggered',
      );
      expect(triggeredCalls).toHaveLength(1);

      const event = triggeredCalls[0][0] as { payload: { taskId: string; taskName: string; triggerType: string } };
      expect(event.payload.taskId).toBe(task.id);
      expect(event.payload.taskName).toBe(task.name);
      expect(event.payload.triggerType).toBe('scheduled');
    });

    it('emits scheduler.task_triggered with retry triggerType on retry', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const eventBus = createStubEventBus();

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
        retryPolicy: { maxRetries: 3, backoffType: 'fixed', baseDelayMs: 1000, maxDelayMs: 5000 },
      });
      await taskRepo.put(task);

      await runRepo.put(makeScheduledRun({
        taskId: task.id,
        status: 'failed',
        retryCount: 0,
        completedAt: '2025-06-01T11:59:50.000Z' as IsoDateString,
        error: 'fail',
      }));

      const deps = createDeps({ taskRepo, runRepo, eventBus });
      await reconcile(deps);

      const triggeredCalls = eventBus.emit.mock.calls.filter(
        (call: unknown[]) => (call[0] as { type: string }).type === 'scheduler.task_triggered',
      );
      expect(triggeredCalls).toHaveLength(1);
      expect((triggeredCalls[0][0] as { payload: { triggerType: string } }).payload.triggerType).toBe('retry');
    });

    it('emits scheduler.task_catchup_executed for catch_up policy with multiple missed runs', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const eventBus = createStubEventBus();

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T09:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'catch_up',
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);

      const deps = createDeps({ taskRepo, runRepo, eventBus });
      await reconcile(deps);

      const catchupCalls = eventBus.emit.mock.calls.filter(
        (call: unknown[]) => (call[0] as { type: string }).type === 'scheduler.task_catchup_executed',
      );
      expect(catchupCalls).toHaveLength(1);

      const event = catchupCalls[0][0] as { payload: { missedRunCount: number; oldestMissedAt: string; policy: string } };
      expect(event.payload.missedRunCount).toBe(3);
      expect(event.payload.oldestMissedAt).toBe('2025-06-01T09:00:00.000Z');
      expect(event.payload.policy).toBe('catch_up');
    });

    it('does not emit catchup event for single replay run', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const eventBus = createStubEventBus();

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
      });
      await taskRepo.put(task);

      const deps = createDeps({ taskRepo, runRepo, eventBus });
      await reconcile(deps);

      const catchupCalls = eventBus.emit.mock.calls.filter(
        (call: unknown[]) => (call[0] as { type: string }).type === 'scheduler.task_catchup_executed',
      );
      expect(catchupCalls).toHaveLength(0);
    });

    it('does not emit events when eventBus is not provided', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
      });
      await taskRepo.put(task);

      // No eventBus — should not throw
      const deps = createDeps({ taskRepo, runRepo });
      const result = await reconcile(deps);
      expect(result.ran).toBe(1);
    });
  });

  describe('app closed then reopen (catch-up scenarios)', () => {
    it('executes all missed runs with catch_up policy after app reopen', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      // Task was due every hour, last ran 3 hours ago
      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T09:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'catch_up',
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      // Simulates startup reconcile: now = 12:00, missed 09:00, 10:00, 11:00
      const result = await reconcile(deps);
      expect(result.ran).toBe(3);
      expect(executedRuns).toHaveLength(3);

      // nextRunAt is advanced past now
      const updated = await taskRepo.get(task.id);
      expect(updated!.nextRunAt! > '2025-06-01T12:00:00.000Z').toBe(true);
    });

    it('executes exactly one run with replay policy after app reopen', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T09:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'replay',
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      expect(result.ran).toBe(1);
      expect(executedRuns).toHaveLength(1);

      // nextRunAt is advanced past now
      const updated = await taskRepo.get(task.id);
      expect(updated!.nextRunAt! > '2025-06-01T12:00:00.000Z').toBe(true);
    });

    it('skips missed runs with skip policy but advances nextRunAt after app reopen', async () => {
      const taskRepo = new StubScheduledTaskRepository();
      const runRepo = new StubScheduledRunRepository();
      const executedRuns: Array<{ task: ScheduledTask; run: ScheduledRun }> = [];

      const task = makeScheduledTask({
        enabled: true,
        nextRunAt: '2025-06-01T09:00:00.000Z' as IsoDateString,
        missedRunPolicy: 'skip',
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);

      const deps = createDeps({
        taskRepo,
        runRepo,
        executeScheduledRun: async (t, r) => { executedRuns.push({ task: t, run: r }); },
      });

      const result = await reconcile(deps);
      expect(result.ran).toBe(0);
      expect(executedRuns).toHaveLength(0);

      const updated = await taskRepo.get(task.id);
      expect(updated!.nextRunAt! > '2025-06-01T12:00:00.000Z').toBe(true);
    });
  });
});
