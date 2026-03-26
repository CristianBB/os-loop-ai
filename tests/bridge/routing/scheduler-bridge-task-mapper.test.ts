import { describe, it, expect } from 'vitest';
import { bridgeTaskToLocal, localTaskToBridgeCreate } from '@/lib/scheduler/routing/bridge-task-mapper';
import type { BridgeSchedulerTask } from '@/lib/bridge/contracts';
import type { ScheduledTask, UUIDv7, IsoDateString } from '@/types';

describe('bridge-task-mapper', () => {
  describe('bridgeTaskToLocal', () => {
    it('converts a bridge task to a local ScheduledTask', () => {
      const bridge: BridgeSchedulerTask = {
        id: 'task-001',
        schedule: '*/5 * * * *',
        enabled: true,
        lastRunAt: '2026-03-26T12:00:00.000Z',
        nextRunAt: '2026-03-26T12:05:00.000Z',
        metadata: { name: 'cleanup', description: 'Cleanup temp files' },
      };

      const local = bridgeTaskToLocal(bridge);

      expect(local.id).toBe('task-001');
      expect(local.name).toBe('cleanup');
      expect(local.description).toBe('Cleanup temp files');
      expect(local.schedule.type).toBe('cron');
      expect(local.schedule.cronExpression).toBe('*/5 * * * *');
      expect(local.enabled).toBe(true);
      expect(local.nextRunAt).toBe('2026-03-26T12:05:00.000Z');
    });

    it('uses task ID as name when metadata.name is missing', () => {
      const bridge: BridgeSchedulerTask = {
        id: 'task-002',
        schedule: '0 * * * *',
        enabled: false,
        lastRunAt: null,
        nextRunAt: null,
        metadata: {},
      };

      const local = bridgeTaskToLocal(bridge);

      expect(local.name).toBe('task-002');
      expect(local.description).toBe('');
    });
  });

  describe('localTaskToBridgeCreate', () => {
    it('converts a cron-based task to bridge format', () => {
      const task: ScheduledTask = {
        id: '01942e8f-0000-7000-8000-000000000010' as UUIDv7,
        name: 'daily-report',
        description: 'Generate daily report',
        schedule: {
          type: 'cron',
          intervalMs: null,
          cronExpression: '0 9 * * *',
          scheduledAt: null,
        },
        enabled: true,
        lastRunId: null,
        nextRunAt: null,
        missedRunPolicy: 'skip',
        retryPolicy: null,
        executionMode: 'local',
        createdAt: '2026-03-26T12:00:00.000Z' as IsoDateString,
        updatedAt: '2026-03-26T12:00:00.000Z' as IsoDateString,
      };

      const bridgeReq = localTaskToBridgeCreate(task);

      expect(bridgeReq.id).toBe(task.id);
      expect(bridgeReq.schedule).toBe('0 9 * * *');
      expect(bridgeReq.enabled).toBe(true);
      expect(bridgeReq.metadata.name).toBe('daily-report');
    });

    it('converts interval-based task to approximate cron', () => {
      const task: ScheduledTask = {
        id: '01942e8f-0000-7000-8000-000000000011' as UUIDv7,
        name: 'heartbeat',
        description: 'Heartbeat check',
        schedule: {
          type: 'interval',
          intervalMs: 300000, // 5 minutes
          cronExpression: null,
          scheduledAt: null,
        },
        enabled: true,
        lastRunId: null,
        nextRunAt: null,
        missedRunPolicy: 'skip',
        retryPolicy: null,
        executionMode: 'local',
        createdAt: '2026-03-26T12:00:00.000Z' as IsoDateString,
        updatedAt: '2026-03-26T12:00:00.000Z' as IsoDateString,
      };

      const bridgeReq = localTaskToBridgeCreate(task);

      expect(bridgeReq.schedule).toBe('*/5 * * * *');
    });
  });
});
