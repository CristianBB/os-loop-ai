/**
 * Bridge contract barrel export.
 *
 * All canonical bridge types, constants, and helpers are re-exported from here.
 */

export {
  BRIDGE_PROTOCOL_VERSION,
  BRIDGE_DEFAULT_PORT,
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
  BridgePlatform,
  BridgeCapabilityName,
  BridgeCustomProtocolAction,
  BridgeStatus,
  BridgeStatusInput,
  BridgeActivationState,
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
  BridgePackageManagerName,
  BridgeSystemToolStatus,
  BridgeSystemToolSource,
  BridgeCommandRunKind,
  BridgeCommandRunStatus,
  BridgeInstallMethodKind,
  BridgeSystemOsBlock,
  BridgeSystemShellBlock,
  BridgeSystemPackageManagerEntry,
  BridgeSystemInfoResponse,
  BridgeSystemToolEntry,
  BridgeSystemToolListResponse,
  BridgeSystemLocateRequest,
  BridgeSystemLocateResponse,
  BridgeSystemInstallMethod,
  BridgeSystemInstallRequest,
  BridgeSystemInstallResponse,
  BridgeSystemExecuteRequest,
  BridgeSystemExecuteResponse,
  BridgeCommandRunSummaryBlock,
  BridgeCommandRunSummary,
  BridgeCommandRunListResponse,
  BridgeCommandRunCommandBlock,
  BridgeCommandRunDetail,
  BridgeCommandTerminateResponse,
  BridgeRecipeVersionStrategy,
  BridgeRecipeInstallMethod,
  BridgeRecipeVerify,
  BridgeToolRecipe,
  BridgeToolRecipeListResponse,
  BridgeToolRecipeResolveRequest,
  BridgeResolvedRecipeInstallMethod,
  BridgeToolRecipeResolveSuccess,
  BridgeToolRecipeResolveFailureCode,
  BridgeToolRecipeResolveFailure,
  BridgeToolRecipeResolveResponse,
  ToolInstallStrategy,
  BridgeRequestContextSource,
  BridgeRequestContext,
  BridgeInstallDecision,
  BridgeInstallRejectionReason,
  BridgeSystemInstallAccepted,
  BridgeSystemInstallRejected,
  BridgeCommandDecision,
  BridgeCommandRejectionCode,
  BridgeCommandRejectionReason,
  BridgeSystemExecuteAccepted,
  BridgeSystemExecuteRejected,
  BridgeWhitelistContextScope,
  BridgeWhitelistRule,
  BridgeCommandPermissionListResponse,
  BridgeRuntimeResponse,
} from './system';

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
  BridgeJobCreatedPayload,
  BridgeJobUpdatedPayload,
  BridgeJobRecoveringPayload,
  BridgeJobRecoveredPayload,
  BridgeJobUnrecoverablePayload,
} from './events';

export type {
  BridgeJobKind,
  BridgeJobStatus,
  BridgeJobSummaryInfo,
  BridgeJobSummary,
  BridgeJobDetail,
  BridgeJobListResponse,
} from './jobs';

export { BRIDGE_ROUTES, resolveRoutePath } from './routes';
export type { HttpMethod, RouteDefinition, BridgeRouteName } from './routes';

export { BridgeError } from './errors';
export type { BridgeErrorCode } from './errors';
