import type {
  IsoDateString,
  UUIDv7,
  ScheduleDefinition,
  ScheduledTask,
  ScheduledRun,
  RetryPolicy,
  MissedRunPolicy,
  ScheduledTaskExecutionMode,
  SystemToolScope,
} from '@/types';
import { CronExpressionParser } from 'cron-parser';

export interface MissedRunIntent {
  scheduledAt: IsoDateString;
}

export interface CreateTaskInput {
  name: string;
  description: string;
  schedule: ScheduleDefinition;
  missedRunPolicy: MissedRunPolicy;
  retryPolicy: RetryPolicy | null;
  executionMode?: ScheduledTaskExecutionMode;
  systemToolScope?: SystemToolScope | null;
}

export type UpdateTaskInput = Partial<
  Pick<ScheduledTask, 'name' | 'description' | 'schedule' | 'missedRunPolicy' | 'retryPolicy' | 'enabled' | 'systemToolScope'>
>;

/**
 * Compute the next run time for a schedule after a given timestamp.
 */
export function computeNextRunAt(
  schedule: ScheduleDefinition,
  afterTimestamp: IsoDateString,
): IsoDateString | null {
  switch (schedule.type) {
    case 'interval': {
      if (schedule.intervalMs === null) return null;
      const afterMs = new Date(afterTimestamp).getTime();
      return new Date(afterMs + schedule.intervalMs).toISOString() as IsoDateString;
    }

    case 'cron': {
      if (!schedule.cronExpression) return null;
      const interval = CronExpressionParser.parse(schedule.cronExpression, {
        currentDate: new Date(afterTimestamp),
        tz: 'UTC',
      });
      const next = interval.next();
      return next.toISOString() as IsoDateString;
    }

    case 'once': {
      if (!schedule.scheduledAt) return null;
      if (schedule.scheduledAt > afterTimestamp) {
        return schedule.scheduledAt;
      }
      return null;
    }
  }
}

/**
 * Compute missed run intents based on the task's missed-run policy.
 */
export function computeMissedRuns(
  task: ScheduledTask,
  now: IsoDateString,
): MissedRunIntent[] {
  if (!task.nextRunAt || task.nextRunAt > now) return [];

  const policy: MissedRunPolicy = task.missedRunPolicy ?? 'skip';

  if (task.schedule.type === 'once') {
    return [{ scheduledAt: task.nextRunAt }];
  }

  switch (policy) {
    case 'skip':
      return [];

    case 'replay':
      return [{ scheduledAt: task.nextRunAt }];

    case 'catch_up': {
      const intents: MissedRunIntent[] = [];
      let cursor = task.nextRunAt;
      const maxIntents = 50;

      while (cursor < now && intents.length < maxIntents) {
        intents.push({ scheduledAt: cursor });
        const next = computeNextRunAt(task.schedule, cursor);
        if (!next || next <= cursor) break;
        cursor = next;
      }

      return intents;
    }
  }
}

/**
 * Compute retry delay in milliseconds based on the retry policy.
 */
export function computeRetryDelay(policy: RetryPolicy, retryCount: number): number {
  if (policy.backoffType === 'fixed') {
    return policy.baseDelayMs;
  }

  // Exponential backoff
  const delay = policy.baseDelayMs * Math.pow(2, retryCount);
  return Math.min(delay, policy.maxDelayMs);
}

/**
 * Determine whether a failed run should be retried.
 */
export function shouldRetry(run: ScheduledRun, policy: RetryPolicy | null): boolean {
  if (!policy) return false;
  if (run.status !== 'failed') return false;
  return run.retryCount < policy.maxRetries;
}

/**
 * Factory: create a new ScheduledTask from input.
 */
export function createScheduledTask(
  input: CreateTaskInput,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): ScheduledTask {
  const now = tsGen();
  const nextRunAt = computeNextRunAt(input.schedule, now);

  return {
    id: idGen(),
    name: input.name,
    description: input.description,
    schedule: input.schedule,
    enabled: true,
    lastRunId: null,
    nextRunAt,
    missedRunPolicy: input.missedRunPolicy,
    retryPolicy: input.retryPolicy,
    executionMode: input.executionMode ?? 'local',
    systemToolScope: input.systemToolScope ?? null,
    createdAt: now,
    updatedAt: now,
  };
}
