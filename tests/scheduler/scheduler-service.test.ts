import { describe, it, expect } from 'vitest';
import type { IsoDateString, RetryPolicy, ScheduleDefinition, ScheduledRun, UUIDv7 } from '@/types';
import {
  computeNextRunAt,
  computeMissedRuns,
  computeRetryDelay,
  shouldRetry,
  createScheduledTask,
} from '@/lib/scheduler/core/scheduler-service';
import { makeIdGen, makeTsGen, makeScheduledTask, makeCreateTaskInput, makeScheduledRun } from './scheduler-test-helpers';

describe('scheduler-service', () => {
  describe('computeNextRunAt', () => {
    it('adds intervalMs for interval schedule', () => {
      const schedule: ScheduleDefinition = {
        type: 'interval',
        intervalMs: 60_000,
        cronExpression: null,
        scheduledAt: null,
      };
      const after = '2025-06-01T12:00:00.000Z' as IsoDateString;
      const next = computeNextRunAt(schedule, after);
      expect(next).toBe('2025-06-01T12:01:00.000Z');
    });

    it('returns null for interval with null intervalMs', () => {
      const schedule: ScheduleDefinition = {
        type: 'interval',
        intervalMs: null,
        cronExpression: null,
        scheduledAt: null,
      };
      const after = '2025-06-01T12:00:00.000Z' as IsoDateString;
      expect(computeNextRunAt(schedule, after)).toBeNull();
    });

    it('computes next cron occurrence', () => {
      const schedule: ScheduleDefinition = {
        type: 'cron',
        intervalMs: null,
        cronExpression: '0 12 * * *', // every day at 12:00
        scheduledAt: null,
      };
      const after = '2025-06-01T12:00:00.000Z' as IsoDateString;
      const next = computeNextRunAt(schedule, after);
      // Next occurrence after 2025-06-01 12:00 is 2025-06-02 12:00
      expect(next).toBe('2025-06-02T12:00:00.000Z');
    });

    it('returns null for cron with null expression', () => {
      const schedule: ScheduleDefinition = {
        type: 'cron',
        intervalMs: null,
        cronExpression: null,
        scheduledAt: null,
      };
      const after = '2025-06-01T12:00:00.000Z' as IsoDateString;
      expect(computeNextRunAt(schedule, after)).toBeNull();
    });

    it('returns scheduledAt for once schedule if in future', () => {
      const schedule: ScheduleDefinition = {
        type: 'once',
        intervalMs: null,
        cronExpression: null,
        scheduledAt: '2025-06-02T10:00:00.000Z' as IsoDateString,
      };
      const after = '2025-06-01T12:00:00.000Z' as IsoDateString;
      expect(computeNextRunAt(schedule, after)).toBe('2025-06-02T10:00:00.000Z');
    });

    it('returns null for once schedule if in past', () => {
      const schedule: ScheduleDefinition = {
        type: 'once',
        intervalMs: null,
        cronExpression: null,
        scheduledAt: '2025-05-31T10:00:00.000Z' as IsoDateString,
      };
      const after = '2025-06-01T12:00:00.000Z' as IsoDateString;
      expect(computeNextRunAt(schedule, after)).toBeNull();
    });

    it('returns null for once schedule with null scheduledAt', () => {
      const schedule: ScheduleDefinition = {
        type: 'once',
        intervalMs: null,
        cronExpression: null,
        scheduledAt: null,
      };
      const after = '2025-06-01T12:00:00.000Z' as IsoDateString;
      expect(computeNextRunAt(schedule, after)).toBeNull();
    });
  });

  describe('computeMissedRuns', () => {
    it('skip policy returns zero intents', () => {
      const task = makeScheduledTask({
        missedRunPolicy: 'skip',
        nextRunAt: '2025-06-01T10:00:00.000Z' as IsoDateString,
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      const now = '2025-06-01T14:00:00.000Z' as IsoDateString;
      const intents = computeMissedRuns(task, now);
      expect(intents).toHaveLength(0);
    });

    it('replay policy returns exactly one intent', () => {
      const task = makeScheduledTask({
        missedRunPolicy: 'replay',
        nextRunAt: '2025-06-01T10:00:00.000Z' as IsoDateString,
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      const now = '2025-06-01T14:00:00.000Z' as IsoDateString;
      const intents = computeMissedRuns(task, now);
      expect(intents).toHaveLength(1);
      expect(intents[0].scheduledAt).toBe('2025-06-01T10:00:00.000Z');
    });

    it('catch_up policy returns one intent per missed period', () => {
      const task = makeScheduledTask({
        missedRunPolicy: 'catch_up',
        nextRunAt: '2025-06-01T10:00:00.000Z' as IsoDateString,
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });
      // 4 hours have passed, so 4 missed runs
      const now = '2025-06-01T14:00:00.000Z' as IsoDateString;
      const intents = computeMissedRuns(task, now);
      expect(intents).toHaveLength(4);
      expect(intents[0].scheduledAt).toBe('2025-06-01T10:00:00.000Z');
      expect(intents[1].scheduledAt).toBe('2025-06-01T11:00:00.000Z');
      expect(intents[2].scheduledAt).toBe('2025-06-01T12:00:00.000Z');
      expect(intents[3].scheduledAt).toBe('2025-06-01T13:00:00.000Z');
    });

    it('catch_up caps at 50 intents to prevent runaway', () => {
      const task = makeScheduledTask({
        missedRunPolicy: 'catch_up',
        nextRunAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
        schedule: { type: 'interval', intervalMs: 60_000, cronExpression: null, scheduledAt: null },
      });
      // Very far in future
      const now = '2025-06-01T00:00:00.000Z' as IsoDateString;
      const intents = computeMissedRuns(task, now);
      expect(intents.length).toBeLessThanOrEqual(50);
    });

    it('returns one intent for once schedule regardless of policy', () => {
      const task = makeScheduledTask({
        missedRunPolicy: 'catch_up',
        nextRunAt: '2025-06-01T10:00:00.000Z' as IsoDateString,
        schedule: { type: 'once', intervalMs: null, cronExpression: null, scheduledAt: '2025-06-01T10:00:00.000Z' as IsoDateString },
      });
      const now = '2025-06-01T14:00:00.000Z' as IsoDateString;
      const intents = computeMissedRuns(task, now);
      expect(intents).toHaveLength(1);
    });

    it('returns empty if task nextRunAt is in future', () => {
      const task = makeScheduledTask({
        missedRunPolicy: 'catch_up',
        nextRunAt: '2025-06-02T10:00:00.000Z' as IsoDateString,
      });
      const now = '2025-06-01T14:00:00.000Z' as IsoDateString;
      const intents = computeMissedRuns(task, now);
      expect(intents).toHaveLength(0);
    });

    it('returns empty if task nextRunAt is null', () => {
      const task = makeScheduledTask({ nextRunAt: null });
      const now = '2025-06-01T14:00:00.000Z' as IsoDateString;
      const intents = computeMissedRuns(task, now);
      expect(intents).toHaveLength(0);
    });
  });

  describe('computeRetryDelay', () => {
    it('returns baseDelayMs for fixed backoff', () => {
      const policy: RetryPolicy = {
        maxRetries: 3,
        backoffType: 'fixed',
        baseDelayMs: 5000,
        maxDelayMs: 60_000,
      };
      expect(computeRetryDelay(policy, 0)).toBe(5000);
      expect(computeRetryDelay(policy, 2)).toBe(5000);
    });

    it('returns exponential backoff capped at maxDelayMs', () => {
      const policy: RetryPolicy = {
        maxRetries: 5,
        backoffType: 'exponential',
        baseDelayMs: 1000,
        maxDelayMs: 10_000,
      };
      expect(computeRetryDelay(policy, 0)).toBe(1000);   // 1000 * 2^0
      expect(computeRetryDelay(policy, 1)).toBe(2000);   // 1000 * 2^1
      expect(computeRetryDelay(policy, 2)).toBe(4000);   // 1000 * 2^2
      expect(computeRetryDelay(policy, 3)).toBe(8000);   // 1000 * 2^3
      expect(computeRetryDelay(policy, 4)).toBe(10_000); // 1000 * 2^4 = 16000, capped at 10000
    });
  });

  describe('shouldRetry', () => {
    it('returns true when failed and retryCount below max', () => {
      const run = makeScheduledRun({ status: 'failed', retryCount: 1 });
      const policy: RetryPolicy = {
        maxRetries: 3,
        backoffType: 'fixed',
        baseDelayMs: 1000,
        maxDelayMs: 5000,
      };
      expect(shouldRetry(run, policy)).toBe(true);
    });

    it('returns false when retryCount equals maxRetries', () => {
      const run = makeScheduledRun({ status: 'failed', retryCount: 3 });
      const policy: RetryPolicy = {
        maxRetries: 3,
        backoffType: 'fixed',
        baseDelayMs: 1000,
        maxDelayMs: 5000,
      };
      expect(shouldRetry(run, policy)).toBe(false);
    });

    it('returns false when policy is null', () => {
      const run = makeScheduledRun({ status: 'failed', retryCount: 0 });
      expect(shouldRetry(run, null)).toBe(false);
    });

    it('returns false when run is not failed', () => {
      const run = makeScheduledRun({ status: 'completed', retryCount: 0 });
      const policy: RetryPolicy = {
        maxRetries: 3,
        backoffType: 'fixed',
        baseDelayMs: 1000,
        maxDelayMs: 5000,
      };
      expect(shouldRetry(run, policy)).toBe(false);
    });
  });

  describe('createScheduledTask', () => {
    it('creates a valid task with computed nextRunAt', () => {
      const input = makeCreateTaskInput();
      const idGen = makeIdGen();
      const tsGen = makeTsGen();
      const task = createScheduledTask(input, idGen, tsGen);

      expect(task.id).toBeTruthy();
      expect(task.name).toBe('Daily summary');
      expect(task.description).toBe('Generate a daily summary of activity');
      expect(task.enabled).toBe(true);
      expect(task.missedRunPolicy).toBe('skip');
      expect(task.retryPolicy).toBeNull();
      expect(task.lastRunId).toBeNull();
      expect(task.nextRunAt).not.toBeNull();
      expect(task.createdAt).toBeTruthy();
      expect(task.updatedAt).toBeTruthy();
    });

    it('preserves systemToolScope with allowedSystemOperations and allowedInstallSources', () => {
      const input = makeCreateTaskInput({
        systemToolScope: {
          usesSystemTools: true,
          allowedSystemOperations: {
            installTools: true,
            executeCommands: true,
          },
          allowedInstallSources: {
            recipe: true,
            custom: false,
          },
        },
      });
      const idGen = makeIdGen();
      const tsGen = makeTsGen();
      const task = createScheduledTask(input, idGen, tsGen);

      expect(task.systemToolScope).not.toBeNull();
      expect(task.systemToolScope!.usesSystemTools).toBe(true);
      expect(task.systemToolScope!.allowedSystemOperations.installTools).toBe(true);
      expect(task.systemToolScope!.allowedSystemOperations.executeCommands).toBe(true);
      expect(task.systemToolScope!.allowedInstallSources).toEqual({ recipe: true, custom: false });
    });

    it('defaults systemToolScope to null when not provided', () => {
      const input = makeCreateTaskInput();
      const idGen = makeIdGen();
      const tsGen = makeTsGen();
      const task = createScheduledTask(input, idGen, tsGen);

      expect(task.systemToolScope).toBeNull();
    });

    it('computes nextRunAt for once schedule', () => {
      const input = makeCreateTaskInput({
        schedule: {
          type: 'once',
          intervalMs: null,
          cronExpression: null,
          scheduledAt: '2025-07-01T10:00:00.000Z' as IsoDateString,
        },
      });
      const idGen = makeIdGen();
      const tsGen = makeTsGen();
      const task = createScheduledTask(input, idGen, tsGen);
      expect(task.nextRunAt).toBe('2025-07-01T10:00:00.000Z');
    });
  });
});
