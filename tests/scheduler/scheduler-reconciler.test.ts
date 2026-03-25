import { describe, it, expect, beforeEach } from 'vitest';
import type { ScheduledTask, ScheduledRun, UUIDv7, IsoDateString } from '@/types';
import { reconcile } from '@/lib/scheduler/scheduler-reconciler';
import type { ReconcilerDeps } from '@/lib/scheduler/scheduler-reconciler';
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
});
