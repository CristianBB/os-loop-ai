/**
 * WebSocket event contracts.
 *
 * All events are received via ws://127.0.0.1:{port}/ws/v1/events?sessionToken=<token>
 * The web app opens the socket; the bridge never initiates callbacks.
 */

// --- Event type union (exact 11 event names from spec) ---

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
  | 'system.command.terminated';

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
  readonly tools: readonly { id: string; displayName: string; status: string; version: string | null; path: string | null; source: string }[];
}

export interface BridgeSystemToolInstallStartedPayload {
  readonly runId: string;
  readonly toolId: string;
  readonly displayName: string;
}

export interface BridgeSystemToolInstallProgressPayload {
  readonly runId: string;
  readonly toolId: string;
  readonly progress: number;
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
] as const;
