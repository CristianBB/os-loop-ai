/**
 * Bridge contract barrel export.
 *
 * All canonical bridge types, constants, and helpers are re-exported from here.
 */

export {
  BRIDGE_PROTOCOL_VERSION,
  BRIDGE_DISCOVERY_PORTS,
  BRIDGE_API_BASE,
  BRIDGE_WS_PATH,
  BRIDGE_AUTH_HEADER,
  BRIDGE_DOWNLOAD_URLS,
  BRIDGE_ALLOWED_ORIGINS,
  BRIDGE_STATUS_VALUES,
  buildCustomProtocolUrl,
  deriveBridgeStatus,
} from './protocol';
export type {
  BridgeDiscoveryPort,
  BridgePlatform,
  BridgeCapabilityName,
  BridgeCustomProtocolAction,
  BridgeStatus,
  BridgeStatusInput,
} from './protocol';

export type { BridgeOsInfo, BridgeHealthResponse } from './health';

export type {
  BridgeClientInfo,
  BridgeHandshakeRequest,
  BridgeSessionInfo,
  BridgeHandshakeResponse,
  BridgeSessionRefreshRequest,
  BridgeSessionRefreshResponse,
} from './session';

export type { BridgeInfoResponse, BridgeCapabilitiesResponse } from './info';

export type {
  BridgeMcpTransportType,
  BridgeMcpBrowserCompatibility,
  BridgeMcpServerStatus,
  BridgeMcpServer,
  BridgeMcpServerListResponse,
  BridgeMcpServerCreateRequest,
  BridgeMcpServerUpdateRequest,
  BridgeMcpServerCapabilitiesResponse,
  BridgeMcpCallRequest,
  BridgeMcpCallResponse,
} from './mcp';

export type {
  BridgeAwakeMode,
  BridgeAwakeStatusResponse,
  BridgeAwakeAcquireRequest,
  BridgeAwakeAcquireResponse,
  BridgeAwakeReleaseRequest,
  BridgeAwakeReleaseResponse,
} from './awake';

export type {
  BridgeSchedulerTask,
  BridgeSchedulerTaskListResponse,
  BridgeSchedulerTaskCreateRequest,
  BridgeSchedulerTaskUpdateRequest,
} from './scheduler';

export type {
  BridgeFilesystemTargetKind,
  BridgeFilesystemEncoding,
  BridgeFilesystemTarget,
  BridgeFilesystemTargetListResponse,
  BridgeFilesystemSelectRequest,
  BridgeFilesystemSelectResponse,
  BridgeFilesystemReadRequest,
  BridgeFilesystemReadResponse,
  BridgeFilesystemWriteRequest,
  BridgeFilesystemWriteResponse,
} from './filesystem';

export {
  BRIDGE_WS_EVENT_TYPES,
} from './events';
export type {
  BridgeWsEventType,
  BridgeWsEventPayloadMap,
  BridgeWsEventEnvelope,
  BridgeReadyPayload,
  BridgeSessionExpiringPayload,
  BridgeSessionExpiredPayload,
  BridgeMcpServerConnectedPayload,
  BridgeMcpServerDisconnectedPayload,
  BridgeMcpServerErrorPayload,
  BridgeMcpCallProgressPayload,
  BridgeAwakeAcquiredPayload,
  BridgeAwakeReleasedPayload,
  BridgeSchedulerTaskCreatedPayload,
  BridgeSchedulerTaskUpdatedPayload,
  BridgeSchedulerTaskDeletedPayload,
  BridgeSchedulerTaskTriggeredPayload,
  BridgeSchedulerTaskFailedPayload,
  BridgeFilesystemSelectionCompletedPayload,
  BridgeFilesystemTargetInvalidatedPayload,
} from './events';

export { BRIDGE_ROUTES, resolveRoutePath } from './routes';
export type { HttpMethod, RouteDefinition, BridgeRouteName } from './routes';

export { BridgeError } from './errors';
export type { BridgeErrorCode } from './errors';
