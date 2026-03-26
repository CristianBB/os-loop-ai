/**
 * Maps between bridge scheduler task format and local ScheduledTask format.
 */

import type { ScheduledTask, UUIDv7, IsoDateString } from '@/types';
import type { BridgeSchedulerTask, BridgeSchedulerTaskCreateRequest } from '@/lib/bridge/contracts';

/**
 * Converts a BridgeSchedulerTask to a local ScheduledTask.
 * Bridge tasks use a simple cron/interval string; we map to ScheduleDefinition.
 */
export function bridgeTaskToLocal(bridge: BridgeSchedulerTask): ScheduledTask {
  const now = new Date().toISOString() as IsoDateString;
  return {
    id: bridge.id as UUIDv7,
    name: (bridge.metadata?.name as string) ?? bridge.id,
    description: (bridge.metadata?.description as string) ?? '',
    schedule: {
      type: 'cron',
      intervalMs: null,
      cronExpression: bridge.schedule,
      scheduledAt: null,
    },
    enabled: bridge.enabled,
    lastRunId: null,
    nextRunAt: (bridge.nextRunAt as IsoDateString) ?? null,
    missedRunPolicy: 'skip',
    retryPolicy: null,
    executionMode: 'local',
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Converts a local ScheduledTask to a BridgeSchedulerTaskCreateRequest.
 */
export function localTaskToBridgeCreate(task: ScheduledTask): BridgeSchedulerTaskCreateRequest {
  const schedule = task.schedule.cronExpression
    ?? (task.schedule.intervalMs ? `*/${Math.round(task.schedule.intervalMs / 60000)} * * * *` : '* * * * *');

  return {
    id: task.id,
    schedule,
    enabled: task.enabled,
    metadata: {
      name: task.name,
      description: task.description,
      executionMode: task.executionMode,
    },
  };
}
