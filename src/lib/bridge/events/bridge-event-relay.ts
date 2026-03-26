/**
 * Bridge event relay — maps bridge WebSocket events to the existing RuntimeEventBus.
 *
 * Only events that have a corresponding RuntimeEventType are relayed.
 * Bridge-specific events (bridge.ready, bridge.session.*) are NOT relayed.
 */

import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import type { BridgeEventSource } from './bridge-event-source';
import type {
  BridgeMcpServerConnectedPayload,
  BridgeMcpServerDisconnectedPayload,
  BridgeMcpServerErrorPayload,
  BridgeAwakeAcquiredPayload,
  BridgeAwakeReleasedPayload,
  BridgeSchedulerTaskCreatedPayload,
  BridgeSchedulerTaskUpdatedPayload,
  BridgeSchedulerTaskDeletedPayload,
  BridgeSchedulerTaskTriggeredPayload,
  BridgeFilesystemSelectionCompletedPayload,
  BridgeFilesystemTargetInvalidatedPayload,
} from '../contracts';

// --- Interface ---

export interface BridgeEventRelay {
  start(): void;
  stop(): void;
}

// --- Dependencies ---

export interface BridgeEventRelayDeps {
  readonly eventSource: BridgeEventSource;
  readonly runtimeEventBus: RuntimeEventBus;
  readonly idGen: () => UUIDv7;
  readonly tsGen: () => IsoDateString;
}

// --- Factory ---

export function createBridgeEventRelay(deps: BridgeEventRelayDeps): BridgeEventRelay {
  const unsubscribers: Array<() => void> = [];
  const syntheticRunId = () => deps.idGen();

  function start(): void {
    // MCP events
    unsubscribers.push(
      deps.eventSource.onEvent('mcp.server.connected', (data: BridgeMcpServerConnectedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'mcp.server.connected',
          payload: {
            serverId: data.serverId,
            serverName: data.displayName,
            toolCount: data.toolCount,
            resourceCount: 0,
            promptCount: 0,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('mcp.server.disconnected', (data: BridgeMcpServerDisconnectedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'mcp.server.disconnected',
          payload: {
            serverId: data.serverId,
            serverName: data.displayName,
            reason: data.reason,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('mcp.server.error', (data: BridgeMcpServerErrorPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'mcp.server.error',
          payload: {
            serverId: data.serverId,
            serverName: data.displayName,
            error: data.error,
          },
        });
      }),
    );

    // Awake events -> wake_lock events
    unsubscribers.push(
      deps.eventSource.onEvent('awake.acquired', (data: BridgeAwakeAcquiredPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'wake_lock.acquired',
          payload: {
            runId: data.lockId,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('awake.released', (data: BridgeAwakeReleasedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'wake_lock.released',
          payload: {
            runId: data.lockId,
            reason: 'explicit',
          },
        });
      }),
    );

    // Scheduler events
    unsubscribers.push(
      deps.eventSource.onEvent('scheduler.task.created', (data: BridgeSchedulerTaskCreatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'scheduler.task_created',
          payload: {
            taskId: data.taskId,
            taskName: data.taskId,
            scheduleType: data.schedule,
            enabled: true,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('scheduler.task.updated', (data: BridgeSchedulerTaskUpdatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'scheduler.task_updated',
          payload: {
            taskId: data.taskId,
            taskName: data.taskId,
            changes: [...data.changes],
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('scheduler.task.deleted', (data: BridgeSchedulerTaskDeletedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'scheduler.task_deleted',
          payload: {
            taskId: data.taskId,
            taskName: data.taskId,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('scheduler.task.triggered', (data: BridgeSchedulerTaskTriggeredPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'scheduler.task_triggered',
          payload: {
            taskId: data.taskId,
            taskName: data.taskId,
            runId: data.runId,
            scheduledAt: data.scheduledAt as IsoDateString,
            triggerType: 'scheduled',
          },
        });
      }),
    );

    // Filesystem events
    unsubscribers.push(
      deps.eventSource.onEvent('filesystem.selection.completed', (data: BridgeFilesystemSelectionCompletedPayload) => {
        for (const target of data.targets) {
          deps.runtimeEventBus.emit({
            eventId: deps.idGen(),
            runId: syntheticRunId(),
            timestamp: deps.tsGen(),
            type: 'filesystem.handle_opened',
            payload: {
              handleId: target.id,
              name: target.name,
              kind: target.kind as 'file' | 'directory',
              skillId: 'bridge',
            },
          });
        }
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('filesystem.target.invalidated', (data: BridgeFilesystemTargetInvalidatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'filesystem.handle_revoked',
          payload: {
            handleId: data.targetId,
            reason: data.reason,
          },
        });
      }),
    );

    // bridge.ready, bridge.session.expiring, bridge.session.expired,
    // mcp.call.progress, scheduler.task.failed — NOT relayed
  }

  function stop(): void {
    for (const unsub of unsubscribers) {
      unsub();
    }
    unsubscribers.length = 0;
  }

  return { start, stop };
}
