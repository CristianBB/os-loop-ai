import type { IsoDateString, UUIDv7, Timestamped } from './common';

export type ScheduleType = 'interval' | 'cron' | 'once';

export type ScheduledTaskExecutionMode = 'local' | 'local_extension';

export type MissedRunPolicy = 'catch_up' | 'replay' | 'skip';

export interface ScheduleDefinition {
  type: ScheduleType;
  intervalMs: number | null;
  cronExpression: string | null;
  scheduledAt: IsoDateString | null;
}

export interface SystemToolScope {
  readonly usesSystemTools: boolean;
  readonly allowedSystemOperations: {
    readonly installTools: boolean;
    readonly executeCommands: boolean;
  };
  readonly allowedInstallSources?: {
    readonly recipe: boolean;
    readonly custom: boolean;
  };
}

export interface ScheduledTask extends Timestamped {
  readonly id: UUIDv7;
  name: string;
  description: string;
  schedule: ScheduleDefinition;
  enabled: boolean;
  lastRunId: UUIDv7 | null;
  nextRunAt: IsoDateString | null;
  missedRunPolicy: MissedRunPolicy;
  retryPolicy: RetryPolicy | null;
  executionMode: ScheduledTaskExecutionMode;
  systemToolScope: SystemToolScope | null;
}

export type ScheduledRunStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface ScheduledRun {
  readonly id: UUIDv7;
  readonly taskId: UUIDv7;
  status: ScheduledRunStatus;
  startedAt: IsoDateString | null;
  completedAt: IsoDateString | null;
  error: string | null;
  retryCount: number;
}

export type BackoffType = 'fixed' | 'exponential';

export interface RetryPolicy {
  maxRetries: number;
  backoffType: BackoffType;
  baseDelayMs: number;
  maxDelayMs: number;
}
