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
  BridgeFilesystemSelectionCompletedPayload,
  BridgeFilesystemTargetInvalidatedPayload,
  BridgeSystemToolInventoryUpdatedPayload,
  BridgeSystemToolInstallStartedPayload,
  BridgeSystemToolInstallProgressPayload,
  BridgeSystemToolInstallCompletedPayload,
  BridgeSystemToolInstallFailedPayload,
  BridgeSystemCommandStartedPayload,
  BridgeSystemCommandStdoutPayload,
  BridgeSystemCommandStderrPayload,
  BridgeSystemCommandCompletedPayload,
  BridgeSystemCommandFailedPayload,
  BridgeSystemCommandTerminatedPayload,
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

    // System tool events
    unsubscribers.push(
      deps.eventSource.onEvent('system.tool.inventory.updated', (data: BridgeSystemToolInventoryUpdatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.tool.inventory.updated',
          payload: {
            tools: data.tools.map((t) => ({ ...t })),
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.tool.install.started', (data: BridgeSystemToolInstallStartedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.tool.install.started',
          payload: {
            runId: data.runId,
            toolId: data.toolId,
            displayName: data.displayName,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.tool.install.progress', (data: BridgeSystemToolInstallProgressPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.tool.install.progress',
          payload: {
            runId: data.runId,
            toolId: data.toolId,
            progress: data.progress,
            message: data.message,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.tool.install.completed', (data: BridgeSystemToolInstallCompletedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.tool.install.completed',
          payload: {
            runId: data.runId,
            toolId: data.toolId,
            displayName: data.displayName,
            version: data.version,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.tool.install.failed', (data: BridgeSystemToolInstallFailedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.tool.install.failed',
          payload: {
            runId: data.runId,
            toolId: data.toolId,
            error: data.error,
          },
        });
      }),
    );

    // System command events
    unsubscribers.push(
      deps.eventSource.onEvent('system.command.started', (data: BridgeSystemCommandStartedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.started',
          payload: {
            runId: data.runId,
            command: data.command,
            args: [...data.args],
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.stdout', (data: BridgeSystemCommandStdoutPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.stdout',
          payload: {
            runId: data.runId,
            chunk: data.chunk,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.stderr', (data: BridgeSystemCommandStderrPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.stderr',
          payload: {
            runId: data.runId,
            chunk: data.chunk,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.completed', (data: BridgeSystemCommandCompletedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.completed',
          payload: {
            runId: data.runId,
            exitCode: data.exitCode,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.failed', (data: BridgeSystemCommandFailedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.failed',
          payload: {
            runId: data.runId,
            error: data.error,
            exitCode: data.exitCode,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.terminated', (data: BridgeSystemCommandTerminatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.terminated',
          payload: {
            runId: data.runId,
          },
        });
      }),
    );

    // bridge.ready, bridge.session.expiring, bridge.session.expired,
    // mcp.call.progress — NOT relayed
  }

  function stop(): void {
    for (const unsub of unsubscribers) {
      unsub();
    }
    unsubscribers.length = 0;
  }

  return { start, stop };
}
