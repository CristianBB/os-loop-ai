/**
 * Bridge event relay — maps bridge WebSocket events to the existing RuntimeEventBus.
 *
 * Only events that have a corresponding RuntimeEventType are relayed.
 * Bridge-specific events (bridge.ready, bridge.session.*) are NOT relayed.
 */

import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import type { BridgeEventSource } from './bridge-event-source';
import type { ExecutionSecretTracker } from '@/lib/secrets';
import { redactString } from '@/lib/secrets';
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
  BridgeCommandPermissionPromptedPayload,
  BridgeCommandPermissionAllowedOncePayload,
  BridgeCommandPermissionAllowedAndWhitelistedPayload,
  BridgeCommandPermissionRejectedPayload,
  BridgeCommandWhitelistUpdatedPayload,
  BridgeRuntimeUpdatedPayload,
  BridgeJobUpdatedPayload,
  BridgeJobUnrecoverablePayload,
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
  readonly executionSecretTracker?: ExecutionSecretTracker;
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
            runId: data.runId,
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
        let command = data.command;
        let args = [...data.args];
        if (deps.executionSecretTracker) {
          const ctx = deps.executionSecretTracker.getRedactionContext(data.runId);
          if (ctx) {
            command = redactString(command, ctx);
            args = args.map((a) => redactString(a, ctx));
          }
        }
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.started',
          payload: {
            runId: data.runId,
            command,
            args,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.stdout', (data: BridgeSystemCommandStdoutPayload) => {
        let chunk = data.chunk;
        if (deps.executionSecretTracker) {
          const ctx = deps.executionSecretTracker.getRedactionContext(data.runId);
          if (ctx) chunk = redactString(chunk, ctx);
        }
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.stdout',
          payload: {
            runId: data.runId,
            chunk,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.stderr', (data: BridgeSystemCommandStderrPayload) => {
        let chunk = data.chunk;
        if (deps.executionSecretTracker) {
          const ctx = deps.executionSecretTracker.getRedactionContext(data.runId);
          if (ctx) chunk = redactString(chunk, ctx);
        }
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.stderr',
          payload: {
            runId: data.runId,
            chunk,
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
        deps.executionSecretTracker?.cleanup(data.runId);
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
        deps.executionSecretTracker?.cleanup(data.runId);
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
        deps.executionSecretTracker?.cleanup(data.runId);
      }),
    );

    // Command permission events
    unsubscribers.push(
      deps.eventSource.onEvent('system.command.permission.prompted', (data: BridgeCommandPermissionPromptedPayload) => {
        let command = data.command;
        let args = [...data.args];
        if (deps.executionSecretTracker) {
          const ctx = deps.executionSecretTracker.getAllActiveSecrets();
          command = redactString(command, ctx);
          args = args.map((a) => redactString(a, ctx));
        }
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.permission.prompted',
          payload: {
            requestId: data.requestId,
            command,
            args,
            reason: data.reason,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.permission.allowed_once', (data: BridgeCommandPermissionAllowedOncePayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.permission.allowed_once',
          payload: {
            requestId: data.requestId,
            runId: data.runId,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.permission.allowed_and_whitelisted', (data: BridgeCommandPermissionAllowedAndWhitelistedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.permission.allowed_and_whitelisted',
          payload: {
            requestId: data.requestId,
            runId: data.runId,
            ruleId: data.ruleId,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.permission.rejected', (data: BridgeCommandPermissionRejectedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.permission.rejected',
          payload: {
            requestId: data.requestId,
            code: data.code,
            message: data.message,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('system.command.whitelist.updated', (data: BridgeCommandWhitelistUpdatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'system.command.whitelist.updated',
          payload: {
            action: data.action,
            ruleId: data.ruleId,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('bridge.runtime.updated', (data: BridgeRuntimeUpdatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'bridge.runtime.updated',
          payload: {
            trayModeEnabled: data.trayModeEnabled,
            commandWhitelistCount: data.commandWhitelistCount,
          },
        });
      }),
    );

    // Bridge job events — relayed for real-time workspace run reconciliation
    unsubscribers.push(
      deps.eventSource.onEvent('bridge.job.updated', (data: BridgeJobUpdatedPayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'bridge.job.updated',
          payload: {
            jobId: data.jobId,
            status: data.status,
          },
        });
      }),
    );

    unsubscribers.push(
      deps.eventSource.onEvent('bridge.job.unrecoverable', (data: BridgeJobUnrecoverablePayload) => {
        deps.runtimeEventBus.emit({
          eventId: deps.idGen(),
          runId: syntheticRunId(),
          timestamp: deps.tsGen(),
          type: 'bridge.job.unrecoverable',
          payload: {
            jobId: data.jobId,
            reason: data.reason,
          },
        });
      }),
    );

    // bridge.ready, bridge.session.expiring, bridge.session.expired,
    // mcp.call.progress — NOT relayed (bridge-internal lifecycle events)
    // bridge.job.created, bridge.job.recovering, bridge.job.recovered
    // — NOT relayed (consumed by bridge store for job state tracking)
  }

  function stop(): void {
    for (const unsub of unsubscribers) {
      unsub();
    }
    unsubscribers.length = 0;
  }

  return { start, stop };
}
