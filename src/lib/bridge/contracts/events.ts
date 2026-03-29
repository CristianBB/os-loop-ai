/**
 * WebSocket event contracts.
 *
 * All events are received via ws://127.0.0.1:{port}/ws/v1/events?sessionToken=<token>
 * The web app opens the socket; the bridge never initiates callbacks.
 */

// --- Event type union ---

export type BridgeWsEventType =
  | 'bridge.ready'
  | 'bridge.session.expiring'
  | 'bridge.session.expired'
  | 'mcp.server.connected'
  | 'mcp.server.disconnected'
  | 'mcp.server.error'
  | 'mcp.call.progress'
  | 'awake.acquired'
  | 'awake.released'
  | 'filesystem.selection.completed'
  | 'filesystem.target.invalidated'
  | 'system.tool.inventory.updated'
  | 'system.tool.install.started'
  | 'system.tool.install.progress'
  | 'system.tool.install.completed'
  | 'system.tool.install.failed'
  | 'system.command.started'
  | 'system.command.stdout'
  | 'system.command.stderr'
  | 'system.command.completed'
  | 'system.command.failed'
  | 'system.command.terminated'
  | 'system.command.permission.prompted'
  | 'system.command.permission.allowed_once'
  | 'system.command.permission.allowed_and_whitelisted'
  | 'system.command.permission.rejected'
  | 'system.command.whitelist.updated'
  | 'bridge.runtime.updated'
  | 'bridge.job.created'
  | 'bridge.job.updated'
  | 'bridge.job.recovering'
  | 'bridge.job.recovered'
  | 'bridge.job.unrecoverable';

// --- Individual payload interfaces ---

export interface BridgeReadyPayload {
  readonly instanceId: string;
  readonly protocolVersion: string;
}

export interface BridgeSessionExpiringPayload {
  readonly expiresAt: string;
  readonly secondsRemaining: number;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface BridgeSessionExpiredPayload {}

export interface BridgeMcpServerConnectedPayload {
  readonly serverId: string;
  readonly displayName: string;
  readonly toolCount: number;
}

export interface BridgeMcpServerDisconnectedPayload {
  readonly serverId: string;
  readonly displayName: string;
  readonly reason: string;
}

export interface BridgeMcpServerErrorPayload {
  readonly serverId: string;
  readonly displayName: string;
  readonly error: string;
}

export interface BridgeMcpCallProgressPayload {
  readonly serverId: string;
  readonly toolName: string;
  readonly progress: number;
  readonly message: string;
}

export interface BridgeAwakeAcquiredPayload {
  readonly lockId: string;
  readonly mode: string;
  readonly reason: string;
}

export interface BridgeAwakeReleasedPayload {
  readonly lockId: string;
}

export interface BridgeFilesystemSelectionCompletedPayload {
  readonly targets: readonly { id: string; kind: string; name: string }[];
}

export interface BridgeFilesystemTargetInvalidatedPayload {
  readonly targetId: string;
  readonly reason: string;
}

// --- System tool event payloads ---

export interface BridgeSystemToolInventoryUpdatedPayload {
  readonly runId: string;
}

export interface BridgeSystemToolInstallStartedPayload {
  readonly runId: string;
  readonly toolId: string;
  readonly displayName: string;
}

export interface BridgeSystemToolInstallProgressPayload {
  readonly runId: string;
  readonly toolId: string;
  readonly progress: number | null;
  readonly message: string;
}

export interface BridgeSystemToolInstallCompletedPayload {
  readonly runId: string;
  readonly toolId: string;
  readonly displayName: string;
  readonly version: string | null;
}

export interface BridgeSystemToolInstallFailedPayload {
  readonly runId: string;
  readonly toolId: string;
  readonly error: string;
}

// --- System command event payloads ---

export interface BridgeSystemCommandStartedPayload {
  readonly runId: string;
  readonly command: string;
  readonly args: readonly string[];
}

export interface BridgeSystemCommandStdoutPayload {
  readonly runId: string;
  readonly chunk: string;
}

export interface BridgeSystemCommandStderrPayload {
  readonly runId: string;
  readonly chunk: string;
}

export interface BridgeSystemCommandCompletedPayload {
  readonly runId: string;
  readonly exitCode: number;
}

export interface BridgeSystemCommandFailedPayload {
  readonly runId: string;
  readonly error: string;
  readonly exitCode: number | null;
}

export interface BridgeSystemCommandTerminatedPayload {
  readonly runId: string;
}

// --- Command permission event payloads ---

export interface BridgeCommandPermissionPromptedPayload {
  readonly requestId: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly reason: string;
}

export interface BridgeCommandPermissionAllowedOncePayload {
  readonly requestId: string;
  readonly runId: string;
}

export interface BridgeCommandPermissionAllowedAndWhitelistedPayload {
  readonly requestId: string;
  readonly runId: string;
  readonly ruleId: string;
}

export interface BridgeCommandPermissionRejectedPayload {
  readonly requestId: string;
  readonly code: string;
  readonly message: string;
}

export interface BridgeCommandWhitelistUpdatedPayload {
  readonly action: 'added' | 'removed';
  readonly ruleId: string;
}

export interface BridgeRuntimeUpdatedPayload {
  readonly trayModeEnabled: boolean;
  readonly commandWhitelistCount: number;
}

// --- Bridge job event payloads ---

export interface BridgeJobCreatedPayload {
  readonly jobId: string;
  readonly status: string;
}

export interface BridgeJobUpdatedPayload {
  readonly jobId: string;
  readonly status: string;
}

export interface BridgeJobRecoveringPayload {
  readonly jobId: string;
  readonly previousStatus: string;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface BridgeJobRecoveredPayload {
  readonly jobId: string;
}

export interface BridgeJobUnrecoverablePayload {
  readonly jobId: string;
  readonly reason: string;
}

// --- Payload map ---

export interface BridgeWsEventPayloadMap {
  'bridge.ready': BridgeReadyPayload;
  'bridge.session.expiring': BridgeSessionExpiringPayload;
  'bridge.session.expired': BridgeSessionExpiredPayload;
  'mcp.server.connected': BridgeMcpServerConnectedPayload;
  'mcp.server.disconnected': BridgeMcpServerDisconnectedPayload;
  'mcp.server.error': BridgeMcpServerErrorPayload;
  'mcp.call.progress': BridgeMcpCallProgressPayload;
  'awake.acquired': BridgeAwakeAcquiredPayload;
  'awake.released': BridgeAwakeReleasedPayload;
  'filesystem.selection.completed': BridgeFilesystemSelectionCompletedPayload;
  'filesystem.target.invalidated': BridgeFilesystemTargetInvalidatedPayload;
  'system.tool.inventory.updated': BridgeSystemToolInventoryUpdatedPayload;
  'system.tool.install.started': BridgeSystemToolInstallStartedPayload;
  'system.tool.install.progress': BridgeSystemToolInstallProgressPayload;
  'system.tool.install.completed': BridgeSystemToolInstallCompletedPayload;
  'system.tool.install.failed': BridgeSystemToolInstallFailedPayload;
  'system.command.started': BridgeSystemCommandStartedPayload;
  'system.command.stdout': BridgeSystemCommandStdoutPayload;
  'system.command.stderr': BridgeSystemCommandStderrPayload;
  'system.command.completed': BridgeSystemCommandCompletedPayload;
  'system.command.failed': BridgeSystemCommandFailedPayload;
  'system.command.terminated': BridgeSystemCommandTerminatedPayload;
  'system.command.permission.prompted': BridgeCommandPermissionPromptedPayload;
  'system.command.permission.allowed_once': BridgeCommandPermissionAllowedOncePayload;
  'system.command.permission.allowed_and_whitelisted': BridgeCommandPermissionAllowedAndWhitelistedPayload;
  'system.command.permission.rejected': BridgeCommandPermissionRejectedPayload;
  'system.command.whitelist.updated': BridgeCommandWhitelistUpdatedPayload;
  'bridge.runtime.updated': BridgeRuntimeUpdatedPayload;
  'bridge.job.created': BridgeJobCreatedPayload;
  'bridge.job.updated': BridgeJobUpdatedPayload;
  'bridge.job.recovering': BridgeJobRecoveringPayload;
  'bridge.job.recovered': BridgeJobRecoveredPayload;
  'bridge.job.unrecoverable': BridgeJobUnrecoverablePayload;
}

// --- Generic event envelope ---

export interface BridgeWsEventEnvelope<T extends BridgeWsEventType = BridgeWsEventType> {
  readonly event: T;
  readonly timestamp: string;
  readonly data: BridgeWsEventPayloadMap[T];
}

// --- All event names as a const array (for validation) ---

export const BRIDGE_WS_EVENT_TYPES: readonly BridgeWsEventType[] = [
  'bridge.ready',
  'bridge.session.expiring',
  'bridge.session.expired',
  'mcp.server.connected',
  'mcp.server.disconnected',
  'mcp.server.error',
  'mcp.call.progress',
  'awake.acquired',
  'awake.released',
  'filesystem.selection.completed',
  'filesystem.target.invalidated',
  'system.tool.inventory.updated',
  'system.tool.install.started',
  'system.tool.install.progress',
  'system.tool.install.completed',
  'system.tool.install.failed',
  'system.command.started',
  'system.command.stdout',
  'system.command.stderr',
  'system.command.completed',
  'system.command.failed',
  'system.command.terminated',
  'system.command.permission.prompted',
  'system.command.permission.allowed_once',
  'system.command.permission.allowed_and_whitelisted',
  'system.command.permission.rejected',
  'system.command.whitelist.updated',
  'bridge.runtime.updated',
  'bridge.job.created',
  'bridge.job.updated',
  'bridge.job.recovering',
  'bridge.job.recovered',
  'bridge.job.unrecoverable',
] as const;
