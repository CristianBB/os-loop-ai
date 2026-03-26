/**
 * WebSocket event contracts.
 *
 * All events are received via ws://127.0.0.1:{port}/ws/v1/events?sessionToken=<token>
 * The web app opens the socket; the bridge never initiates callbacks.
 */

// --- Event type union (exact 17 event names from spec) ---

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
  | 'scheduler.task.created'
  | 'scheduler.task.updated'
  | 'scheduler.task.deleted'
  | 'scheduler.task.triggered'
  | 'scheduler.task.failed'
  | 'filesystem.selection.completed'
  | 'filesystem.target.invalidated';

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

export interface BridgeSchedulerTaskCreatedPayload {
  readonly taskId: string;
  readonly schedule: string;
}

export interface BridgeSchedulerTaskUpdatedPayload {
  readonly taskId: string;
  readonly changes: readonly string[];
}

export interface BridgeSchedulerTaskDeletedPayload {
  readonly taskId: string;
}

export interface BridgeSchedulerTaskTriggeredPayload {
  readonly taskId: string;
  readonly runId: string;
  readonly scheduledAt: string;
}

export interface BridgeSchedulerTaskFailedPayload {
  readonly taskId: string;
  readonly error: string;
}

export interface BridgeFilesystemSelectionCompletedPayload {
  readonly targets: readonly { id: string; kind: string; name: string }[];
}

export interface BridgeFilesystemTargetInvalidatedPayload {
  readonly targetId: string;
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
  'scheduler.task.created': BridgeSchedulerTaskCreatedPayload;
  'scheduler.task.updated': BridgeSchedulerTaskUpdatedPayload;
  'scheduler.task.deleted': BridgeSchedulerTaskDeletedPayload;
  'scheduler.task.triggered': BridgeSchedulerTaskTriggeredPayload;
  'scheduler.task.failed': BridgeSchedulerTaskFailedPayload;
  'filesystem.selection.completed': BridgeFilesystemSelectionCompletedPayload;
  'filesystem.target.invalidated': BridgeFilesystemTargetInvalidatedPayload;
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
  'scheduler.task.created',
  'scheduler.task.updated',
  'scheduler.task.deleted',
  'scheduler.task.triggered',
  'scheduler.task.failed',
  'filesystem.selection.completed',
  'filesystem.target.invalidated',
] as const;
