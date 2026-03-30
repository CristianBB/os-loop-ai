import type { IsoDateString, UUIDv7 } from './common';
import type { VoiceSessionState } from './voice';

// --- Event envelope ---

export type RuntimeEventType =
  | 'run.created'
  | 'run.status'
  | 'run.completed'
  | 'run.failed'
  | 'run.paused'
  | 'run.resumed'
  | 'run.interrupted'
  | 'run.cancelled'
  | 'run.checkpoint'
  | 'thinking.started'
  | 'thinking.updated'
  | 'thinking.completed'
  | 'tool.started'
  | 'tool.progress'
  | 'tool.completed'
  | 'tool.failed'
  | 'skill.started'
  | 'skill.progress'
  | 'skill.completed'
  | 'skill.failed'
  | 'marketplace.search.started'
  | 'marketplace.search.completed'
  | 'skill.install.started'
  | 'skill.install.completed'
  | 'skill.generate.started'
  | 'skill.generate.completed'
  | 'skill.sandbox.started'
  | 'skill.sandbox.failed'
  | 'skill.llm.called'
  | 'skill.oauth.initiated'
  | 'skill.oauth.refreshed'
  | 'skill.oauth.refresh_failed'
  | 'skill.tool.registered'
  | 'skill.setup.required'
  | 'approval.created'
  | 'approval.requested'
  | 'approval.resolved'
  | 'approval.consumed'
  | 'assistant.message.started'
  | 'assistant.message.delta'
  | 'assistant.message.completed'
  | 'memory.persisted'
  | 'conversation.compacted'
  | 'document.changed'
  | 'document.rolledback'
  | 'voice.state.changed'
  | 'filesystem.permission_required'
  | 'filesystem.handle_missing'
  | 'wake_lock.acquired'
  | 'wake_lock.released'
  | 'wake_lock.rejected'
  | 'wake_lock.reacquired'
  | 'scheduler.task_triggered'
  | 'scheduler.task_catchup_executed'
  | 'scheduler.task_created'
  | 'scheduler.task_updated'
  | 'scheduler.task_deleted'
  | 'filesystem.handle_opened'
  | 'filesystem.handle_revoked'
  | 'mcp.server.connected'
  | 'mcp.server.disconnected'
  | 'mcp.server.error'
  | 'mcp.tool.called'
  | 'mcp.capabilities.discovered'
  | 'mcp-server.started'
  | 'mcp-server.stopped'
  | 'mcp-server.tool.called'
  | 'mcp-server.tool.denied'
  | 'mcp-server.resource.read'
  | 'mcp-server.resource.denied'
  | 'mcp.server_addition_requested'
  | 'policy.evaluated'
  | 'environment.state.refreshed'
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
  | 'bridge.job.updated'
  | 'bridge.job.unrecoverable';

// --- Payload interfaces for each event type ---

export interface RunCreatedPayload {
  sessionId: string;
  trigger: 'user_message' | 'system' | 'scheduler' | 'approval_response' | 'recovery' | 'retry';
  predecessorRunId?: string;
  retriedFromRunId?: string;
}

export interface RunStatusPayload {
  status: string;
  message: string;
}

export interface RunCompletedPayload {
  summary: string;
  toolCallsExecuted: number;
  duration: number;
}

export interface RunFailedPayload {
  error: string;
  recoverable: boolean;
  partialResults: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ThinkingStartedPayload {}

export interface ThinkingUpdatedPayload {
  summary: string;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ThinkingCompletedPayload {}

export interface ToolStartedPayload {
  toolId: string;
  toolName: string;
  args: Record<string, unknown>;
}

export interface ToolProgressPayload {
  toolId: string;
  progress: number;
  message: string;
}

export interface ToolCompletedPayload {
  toolId: string;
  toolName: string;
  result: unknown;
  duration: number;
}

export interface ToolFailedPayload {
  toolId: string;
  toolName: string;
  error: string;
  duration: number;
}

export interface SkillStartedPayload {
  skillId: string;
  skillName: string;
}

export interface SkillProgressPayload {
  skillId: string;
  progress: number;
  message: string;
}

export interface SkillCompletedPayload {
  skillId: string;
  result: unknown;
  duration: number;
}

export interface SkillFailedPayload {
  skillId: string;
  error: string;
  duration: number;
}

export interface MarketplaceSearchStartedPayload {
  query: string;
}

export interface MarketplaceSearchCompletedPayload {
  resultCount: number;
  results: Array<{ sourceRepositoryId: string; skillSlug: string; title: string; shortDescription: string; sourceRepositoryUrl: string }>;
  sourcesSummary: Array<{ sourceId: string; sourceLabel: string; status: string; resultCount: number; errorMessage?: string }>;
}

export interface SkillInstallStartedPayload {
  skillId: string;
  skillName: string;
  sourceRepositoryId: string;
  sourceRepositoryUrl: string;
}

export interface SkillInstallCompletedPayload {
  skillId: string;
  skillName: string;
  version: string;
  sourceRepositoryId: string;
  sourceRepositoryUrl: string;
}

export interface SkillGenerateStartedPayload {
  description: string;
  fallbackAfterSearch: boolean;
}

export interface SkillGenerateCompletedPayload {
  skillId: string;
  skillName: string;
}

export interface SkillSandboxStartedPayload {
  skillId: string;
  skillName: string;
  isolation: string;
}

export interface SkillSandboxFailedPayload {
  skillId: string;
  error: string;
}

export interface SkillLlmCalledPayload {
  skillId: string;
  purposeId: string;
  tokensUsed: { prompt: number; completion: number };
}

export interface SkillOAuthInitiatedPayload {
  skillId: string;
  providerId: string;
}

export interface SkillOAuthRefreshedPayload {
  skillId: string;
  providerId: string;
}

export interface SkillOAuthRefreshFailedPayload {
  skillId: string;
  providerId: string;
  error: string;
}

export interface SkillToolRegisteredPayload {
  skillId: string;
  toolName: string;
}

export interface SkillSetupOAuthProvider {
  providerId: string;
  displayName: string;
  grantType: 'authorization_code' | 'client_credentials';
  authorizationUrl: string;
  tokenUrl: string;
  scopes: string[];
  pkceRequired: boolean;
  clientIdBinding: string;
  clientSecretBinding?: string;
  redirectPath: string;
}

export interface SkillSetupRequiredPayload {
  skillId: string;
  skillName: string;
  requiredBindings: Array<{
    name: string;
    scope: string;
    description: string;
    required: boolean;
  }>;
  oauthProviders?: SkillSetupOAuthProvider[];
}

export interface ApprovalRequestedPayload {
  requestId: string;
  action: string;
  reason: string;
  options: string[];
  gatedAction?: Record<string, unknown>;
}

export interface ApprovalResolvedPayload {
  decision: string;
  resolvedBy: 'user' | 'timeout' | 'policy';
}

export interface ApprovalConsumedPayload {
  requestId: string;
  runId: string;
  decision: 'approved' | 'denied' | 'cancelled';
  success: boolean;
  error?: string;
}

export interface AssistantMessageStartedPayload {
  messageId: string;
}

export interface AssistantMessageDeltaPayload {
  messageId: string;
  content: string;
}

export interface AssistantMessageCompletedPayload {
  messageId: string;
  finalContent: string;
}

export interface MemoryPersistedPayload {
  memoryId: string;
  category: string;
  summary: string;
}

export interface ConversationCompactedPayload {
  checkpointId: string;
  messagesCompacted: number;
}

export interface VoiceStateChangedPayload {
  voiceSessionId: string;
  state: VoiceSessionState;
  metadata: Record<string, unknown> | null;
}

export interface RunInterruptedPayload {
  runId: string;
  reason: string;
  checkpointId: string | null;
}

export interface RunCancelledPayload {
  runId: string;
  reason: string;
}

export interface RunCheckpointPayload {
  runId: string;
  checkpointId: string;
  phase: string;
  iteration: number;
}

export interface RunPausedPayload {
  runId: string;
  reason: string;
}

export interface RunResumedPayload {
  runId: string;
  approvalRequestId?: string;
  checkpointId?: string;
}

export interface ApprovalCreatedPayload {
  requestId: string;
  runId: string;
  action: string;
  reason: string;
}

export interface DocumentChangedPayload {
  changeLogId: string;
  documentType: string;
  documentId: string;
  initiatedBy: 'agent' | 'user';
}

export interface DocumentRolledbackPayload {
  changeLogId: string;
  documentType: string;
  documentId: string;
}

export interface FilesystemPermissionRequiredPayload {
  handleId: string;
  handleName: string;
  skillId: string;
  mode: 'read' | 'readwrite';
}

export interface FilesystemHandleMissingPayload {
  handleId: string;
  skillId: string;
  operation: 'read' | 'write';
}

export type WakeLockReleaseReason = 'explicit' | 'system' | 'visibility' | 'run_completed';

export interface WakeLockAcquiredPayload {
  runId: string;
}

export interface WakeLockReleasedPayload {
  runId: string;
  reason: WakeLockReleaseReason;
}

export interface WakeLockRejectedPayload {
  runId: string;
  error: string;
}

export interface WakeLockReacquiredPayload {
  runId: string;
}

// --- Scheduler event payloads ---

export interface SchedulerTaskTriggeredPayload {
  taskId: string;
  taskName: string;
  runId: string;
  scheduledAt: IsoDateString;
  triggerType: 'scheduled' | 'retry';
}

export interface SchedulerTaskCatchupExecutedPayload {
  taskId: string;
  taskName: string;
  missedRunCount: number;
  runIds: string[];
  oldestMissedAt: IsoDateString;
  policy: 'catch_up' | 'replay' | 'skip';
}

export interface SchedulerTaskCreatedPayload {
  taskId: string;
  taskName: string;
  scheduleType: string;
  enabled: boolean;
}

export interface SchedulerTaskUpdatedPayload {
  taskId: string;
  taskName: string;
  changes: string[];
}

export interface SchedulerTaskDeletedPayload {
  taskId: string;
  taskName: string;
}

// --- Filesystem handle lifecycle payloads ---

export interface FilesystemHandleOpenedPayload {
  handleId: string;
  name: string;
  kind: 'file' | 'directory';
  skillId: string;
}

export interface FilesystemHandleRevokedPayload {
  handleId: string;
  reason: string;
}

// --- MCP event payloads ---

export interface McpServerConnectedPayload {
  serverId: string;
  serverName: string;
  toolCount: number;
  resourceCount: number;
  promptCount: number;
}

export interface McpServerDisconnectedPayload {
  serverId: string;
  serverName: string;
  reason: string;
}

export interface McpServerErrorPayload {
  serverId: string;
  serverName: string;
  error: string;
}

export interface McpToolCalledPayload {
  serverId: string;
  serverName: string;
  toolName: string;
  argsSanitized: Record<string, unknown>;
  resultSummary: string;
  duration: number;
  success: boolean;
  error: string | null;
}

export interface McpCapabilitiesDiscoveredPayload {
  serverId: string;
  serverName: string;
  toolCount: number;
  resourceCount: number;
  promptCount: number;
}

// --- MCP server (local) event payloads ---

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface McpLocalServerStartedPayload {}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface McpLocalServerStoppedPayload {}

export interface McpLocalServerToolCalledPayload {
  toolName: string;
  argsSanitized: Record<string, unknown>;
  resultSummary: string;
  duration: number;
  success: boolean;
  error: string | null;
}

export interface McpLocalServerToolDeniedPayload {
  toolName: string;
  reason: string;
}

export interface McpLocalServerResourceReadPayload {
  uri: string;
}

export interface McpLocalServerResourceDeniedPayload {
  uri: string;
  reason: string;
}

export interface McpServerAdditionRequestedPayload {
  proposedName: string;
  proposedUrl: string;
  proposedTransportType: string;
  reason: string;
  proposedHeaders?: Record<string, string>;
}

// --- Policy event payloads ---

export interface PolicyEvaluatedPayload {
  action: string;
  contextSummary: Record<string, unknown>;
  decision: string;
  reasonCode: string;
  matchedRule: string;
}

// --- Environment state event payloads ---

export interface EnvironmentStateRefreshedPayload {
  mcpServerCount: number;
  filesystemHandleCount: number;
  schedulerTaskCount: number;
  wakeLockActive: boolean;
}

// --- System event payloads ---

export interface SystemToolInventoryUpdatedPayload {
  runId: string;
}

export interface SystemToolInstallStartedPayload {
  runId: string;
  toolId: string;
  displayName: string;
}

export interface SystemToolInstallProgressPayload {
  runId: string;
  toolId: string;
  progress: number | null;
  message: string;
}

export interface SystemToolInstallCompletedPayload {
  runId: string;
  toolId: string;
  displayName: string;
  version: string | null;
}

export interface SystemToolInstallFailedPayload {
  runId: string;
  toolId: string;
  error: string;
}

export interface SystemCommandStartedPayload {
  runId: string;
  command: string;
  args: string[];
}

export interface SystemCommandStdoutPayload {
  runId: string;
  chunk: string;
}

export interface SystemCommandStderrPayload {
  runId: string;
  chunk: string;
}

export interface SystemCommandCompletedPayload {
  runId: string;
  exitCode: number;
}

export interface SystemCommandFailedPayload {
  runId: string;
  error: string;
  exitCode: number | null;
}

export interface SystemCommandTerminatedPayload {
  runId: string;
}

// --- Command permission event payloads ---

export interface SystemCommandPermissionPromptedPayload {
  requestId: string;
  command: string;
  args: string[];
  reason: string;
}

export interface SystemCommandPermissionAllowedOncePayload {
  requestId: string;
  runId: string;
}

export interface SystemCommandPermissionAllowedAndWhitelistedPayload {
  requestId: string;
  runId: string;
  ruleId: string;
}

export interface SystemCommandPermissionRejectedPayload {
  requestId: string;
  code: string;
  message: string;
}

export interface SystemCommandWhitelistUpdatedPayload {
  action: 'added' | 'removed';
  ruleId: string;
}

export interface BridgeRuntimeUpdatedPayload {
  trayModeEnabled: boolean;
  commandWhitelistCount: number;
}

export interface BridgeJobUpdatedPayload {
  jobId: string;
  status: string;
}

export interface BridgeJobUnrecoverablePayload {
  jobId: string;
  reason: string;
}

// --- Mapped type: event type string -> payload ---

export interface RuntimeEventPayloadMap {
  'run.created': RunCreatedPayload;
  'run.status': RunStatusPayload;
  'run.completed': RunCompletedPayload;
  'run.failed': RunFailedPayload;
  'run.paused': RunPausedPayload;
  'run.resumed': RunResumedPayload;
  'run.interrupted': RunInterruptedPayload;
  'run.cancelled': RunCancelledPayload;
  'run.checkpoint': RunCheckpointPayload;
  'thinking.started': ThinkingStartedPayload;
  'thinking.updated': ThinkingUpdatedPayload;
  'thinking.completed': ThinkingCompletedPayload;
  'tool.started': ToolStartedPayload;
  'tool.progress': ToolProgressPayload;
  'tool.completed': ToolCompletedPayload;
  'tool.failed': ToolFailedPayload;
  'skill.started': SkillStartedPayload;
  'skill.progress': SkillProgressPayload;
  'skill.completed': SkillCompletedPayload;
  'skill.failed': SkillFailedPayload;
  'marketplace.search.started': MarketplaceSearchStartedPayload;
  'marketplace.search.completed': MarketplaceSearchCompletedPayload;
  'skill.install.started': SkillInstallStartedPayload;
  'skill.install.completed': SkillInstallCompletedPayload;
  'skill.generate.started': SkillGenerateStartedPayload;
  'skill.generate.completed': SkillGenerateCompletedPayload;
  'skill.sandbox.started': SkillSandboxStartedPayload;
  'skill.sandbox.failed': SkillSandboxFailedPayload;
  'skill.llm.called': SkillLlmCalledPayload;
  'skill.oauth.initiated': SkillOAuthInitiatedPayload;
  'skill.oauth.refreshed': SkillOAuthRefreshedPayload;
  'skill.oauth.refresh_failed': SkillOAuthRefreshFailedPayload;
  'skill.tool.registered': SkillToolRegisteredPayload;
  'skill.setup.required': SkillSetupRequiredPayload;
  'approval.created': ApprovalCreatedPayload;
  'approval.requested': ApprovalRequestedPayload;
  'approval.resolved': ApprovalResolvedPayload;
  'approval.consumed': ApprovalConsumedPayload;
  'assistant.message.started': AssistantMessageStartedPayload;
  'assistant.message.delta': AssistantMessageDeltaPayload;
  'assistant.message.completed': AssistantMessageCompletedPayload;
  'memory.persisted': MemoryPersistedPayload;
  'conversation.compacted': ConversationCompactedPayload;
  'document.changed': DocumentChangedPayload;
  'document.rolledback': DocumentRolledbackPayload;
  'voice.state.changed': VoiceStateChangedPayload;
  'filesystem.permission_required': FilesystemPermissionRequiredPayload;
  'filesystem.handle_missing': FilesystemHandleMissingPayload;
  'wake_lock.acquired': WakeLockAcquiredPayload;
  'wake_lock.released': WakeLockReleasedPayload;
  'wake_lock.rejected': WakeLockRejectedPayload;
  'wake_lock.reacquired': WakeLockReacquiredPayload;
  'scheduler.task_triggered': SchedulerTaskTriggeredPayload;
  'scheduler.task_catchup_executed': SchedulerTaskCatchupExecutedPayload;
  'scheduler.task_created': SchedulerTaskCreatedPayload;
  'scheduler.task_updated': SchedulerTaskUpdatedPayload;
  'scheduler.task_deleted': SchedulerTaskDeletedPayload;
  'filesystem.handle_opened': FilesystemHandleOpenedPayload;
  'filesystem.handle_revoked': FilesystemHandleRevokedPayload;
  'mcp.server.connected': McpServerConnectedPayload;
  'mcp.server.disconnected': McpServerDisconnectedPayload;
  'mcp.server.error': McpServerErrorPayload;
  'mcp.tool.called': McpToolCalledPayload;
  'mcp.capabilities.discovered': McpCapabilitiesDiscoveredPayload;
  'mcp-server.started': McpLocalServerStartedPayload;
  'mcp-server.stopped': McpLocalServerStoppedPayload;
  'mcp-server.tool.called': McpLocalServerToolCalledPayload;
  'mcp-server.tool.denied': McpLocalServerToolDeniedPayload;
  'mcp-server.resource.read': McpLocalServerResourceReadPayload;
  'mcp-server.resource.denied': McpLocalServerResourceDeniedPayload;
  'mcp.server_addition_requested': McpServerAdditionRequestedPayload;
  'policy.evaluated': PolicyEvaluatedPayload;
  'environment.state.refreshed': EnvironmentStateRefreshedPayload;
  'system.tool.inventory.updated': SystemToolInventoryUpdatedPayload;
  'system.tool.install.started': SystemToolInstallStartedPayload;
  'system.tool.install.progress': SystemToolInstallProgressPayload;
  'system.tool.install.completed': SystemToolInstallCompletedPayload;
  'system.tool.install.failed': SystemToolInstallFailedPayload;
  'system.command.started': SystemCommandStartedPayload;
  'system.command.stdout': SystemCommandStdoutPayload;
  'system.command.stderr': SystemCommandStderrPayload;
  'system.command.completed': SystemCommandCompletedPayload;
  'system.command.failed': SystemCommandFailedPayload;
  'system.command.terminated': SystemCommandTerminatedPayload;
  'system.command.permission.prompted': SystemCommandPermissionPromptedPayload;
  'system.command.permission.allowed_once': SystemCommandPermissionAllowedOncePayload;
  'system.command.permission.allowed_and_whitelisted': SystemCommandPermissionAllowedAndWhitelistedPayload;
  'system.command.permission.rejected': SystemCommandPermissionRejectedPayload;
  'system.command.whitelist.updated': SystemCommandWhitelistUpdatedPayload;
  'bridge.runtime.updated': BridgeRuntimeUpdatedPayload;
  'bridge.job.updated': BridgeJobUpdatedPayload;
  'bridge.job.unrecoverable': BridgeJobUnrecoverablePayload;
}

// --- Generic typed event envelope ---

export type RuntimeEventOf<T extends RuntimeEventType> = {
  readonly eventId: UUIDv7;
  readonly runId: UUIDv7;
  readonly timestamp: IsoDateString;
  readonly type: T;
  readonly payload: RuntimeEventPayloadMap[T];
};

// --- Full union of all runtime events ---

export type RuntimeEvent = {
  [K in RuntimeEventType]: RuntimeEventOf<K>;
}[RuntimeEventType];

// --- Named event types for direct use ---

export type RunCreatedEvent = RuntimeEventOf<'run.created'>;
export type RunStatusEvent = RuntimeEventOf<'run.status'>;
export type RunCompletedEvent = RuntimeEventOf<'run.completed'>;
export type RunFailedEvent = RuntimeEventOf<'run.failed'>;
export type RunPausedEvent = RuntimeEventOf<'run.paused'>;
export type RunResumedEvent = RuntimeEventOf<'run.resumed'>;
export type RunInterruptedEvent = RuntimeEventOf<'run.interrupted'>;
export type RunCancelledEvent = RuntimeEventOf<'run.cancelled'>;
export type RunCheckpointEvent = RuntimeEventOf<'run.checkpoint'>;
export type ThinkingStartedEvent = RuntimeEventOf<'thinking.started'>;
export type ThinkingUpdatedEvent = RuntimeEventOf<'thinking.updated'>;
export type ThinkingCompletedEvent = RuntimeEventOf<'thinking.completed'>;
export type ToolStartedEvent = RuntimeEventOf<'tool.started'>;
export type ToolProgressEvent = RuntimeEventOf<'tool.progress'>;
export type ToolCompletedEvent = RuntimeEventOf<'tool.completed'>;
export type ToolFailedEvent = RuntimeEventOf<'tool.failed'>;
export type SkillStartedEvent = RuntimeEventOf<'skill.started'>;
export type SkillProgressEvent = RuntimeEventOf<'skill.progress'>;
export type SkillCompletedEvent = RuntimeEventOf<'skill.completed'>;
export type SkillFailedEvent = RuntimeEventOf<'skill.failed'>;
export type MarketplaceSearchStartedEvent = RuntimeEventOf<'marketplace.search.started'>;
export type MarketplaceSearchCompletedEvent = RuntimeEventOf<'marketplace.search.completed'>;
export type SkillInstallStartedEvent = RuntimeEventOf<'skill.install.started'>;
export type SkillInstallCompletedEvent = RuntimeEventOf<'skill.install.completed'>;
export type SkillGenerateStartedEvent = RuntimeEventOf<'skill.generate.started'>;
export type SkillGenerateCompletedEvent = RuntimeEventOf<'skill.generate.completed'>;
export type SkillSandboxStartedEvent = RuntimeEventOf<'skill.sandbox.started'>;
export type SkillSandboxFailedEvent = RuntimeEventOf<'skill.sandbox.failed'>;
export type SkillLlmCalledEvent = RuntimeEventOf<'skill.llm.called'>;
export type SkillOAuthInitiatedEvent = RuntimeEventOf<'skill.oauth.initiated'>;
export type SkillOAuthRefreshedEvent = RuntimeEventOf<'skill.oauth.refreshed'>;
export type SkillOAuthRefreshFailedEvent = RuntimeEventOf<'skill.oauth.refresh_failed'>;
export type SkillToolRegisteredEvent = RuntimeEventOf<'skill.tool.registered'>;
export type SkillSetupRequiredEvent = RuntimeEventOf<'skill.setup.required'>;
export type ApprovalCreatedEvent = RuntimeEventOf<'approval.created'>;
export type ApprovalRequestedEvent = RuntimeEventOf<'approval.requested'>;
export type ApprovalResolvedEvent = RuntimeEventOf<'approval.resolved'>;
export type ApprovalConsumedEvent = RuntimeEventOf<'approval.consumed'>;
export type AssistantMessageStartedEvent = RuntimeEventOf<'assistant.message.started'>;
export type AssistantMessageDeltaEvent = RuntimeEventOf<'assistant.message.delta'>;
export type AssistantMessageCompletedEvent = RuntimeEventOf<'assistant.message.completed'>;
export type MemoryPersistedEvent = RuntimeEventOf<'memory.persisted'>;
export type ConversationCompactedEvent = RuntimeEventOf<'conversation.compacted'>;
export type DocumentChangedEvent = RuntimeEventOf<'document.changed'>;
export type DocumentRolledbackEvent = RuntimeEventOf<'document.rolledback'>;
export type VoiceStateChangedEvent = RuntimeEventOf<'voice.state.changed'>;
export type FilesystemPermissionRequiredEvent = RuntimeEventOf<'filesystem.permission_required'>;
export type FilesystemHandleMissingEvent = RuntimeEventOf<'filesystem.handle_missing'>;
export type WakeLockAcquiredEvent = RuntimeEventOf<'wake_lock.acquired'>;
export type WakeLockReleasedEvent = RuntimeEventOf<'wake_lock.released'>;
export type WakeLockRejectedEvent = RuntimeEventOf<'wake_lock.rejected'>;
export type WakeLockReacquiredEvent = RuntimeEventOf<'wake_lock.reacquired'>;
export type McpServerConnectedEvent = RuntimeEventOf<'mcp.server.connected'>;
export type McpServerDisconnectedEvent = RuntimeEventOf<'mcp.server.disconnected'>;
export type McpServerErrorEvent = RuntimeEventOf<'mcp.server.error'>;
export type McpToolCalledEvent = RuntimeEventOf<'mcp.tool.called'>;
export type McpCapabilitiesDiscoveredEvent = RuntimeEventOf<'mcp.capabilities.discovered'>;
export type McpLocalServerStartedEvent = RuntimeEventOf<'mcp-server.started'>;
export type McpLocalServerStoppedEvent = RuntimeEventOf<'mcp-server.stopped'>;
export type McpLocalServerToolCalledEvent = RuntimeEventOf<'mcp-server.tool.called'>;
export type McpLocalServerToolDeniedEvent = RuntimeEventOf<'mcp-server.tool.denied'>;
export type McpLocalServerResourceReadEvent = RuntimeEventOf<'mcp-server.resource.read'>;
export type McpLocalServerResourceDeniedEvent = RuntimeEventOf<'mcp-server.resource.denied'>;
export type SchedulerTaskTriggeredEvent = RuntimeEventOf<'scheduler.task_triggered'>;
export type SchedulerTaskCatchupExecutedEvent = RuntimeEventOf<'scheduler.task_catchup_executed'>;
export type SchedulerTaskCreatedEvent = RuntimeEventOf<'scheduler.task_created'>;
export type SchedulerTaskUpdatedEvent = RuntimeEventOf<'scheduler.task_updated'>;
export type SchedulerTaskDeletedEvent = RuntimeEventOf<'scheduler.task_deleted'>;
export type FilesystemHandleOpenedEvent = RuntimeEventOf<'filesystem.handle_opened'>;
export type FilesystemHandleRevokedEvent = RuntimeEventOf<'filesystem.handle_revoked'>;
export type McpServerAdditionRequestedEvent = RuntimeEventOf<'mcp.server_addition_requested'>;
export type PolicyEvaluatedEvent = RuntimeEventOf<'policy.evaluated'>;
export type EnvironmentStateRefreshedEvent = RuntimeEventOf<'environment.state.refreshed'>;
export type SystemToolInventoryUpdatedEvent = RuntimeEventOf<'system.tool.inventory.updated'>;
export type SystemToolInstallStartedEvent = RuntimeEventOf<'system.tool.install.started'>;
export type SystemToolInstallProgressEvent = RuntimeEventOf<'system.tool.install.progress'>;
export type SystemToolInstallCompletedEvent = RuntimeEventOf<'system.tool.install.completed'>;
export type SystemToolInstallFailedEvent = RuntimeEventOf<'system.tool.install.failed'>;
export type SystemCommandStartedEvent = RuntimeEventOf<'system.command.started'>;
export type SystemCommandStdoutEvent = RuntimeEventOf<'system.command.stdout'>;
export type SystemCommandStderrEvent = RuntimeEventOf<'system.command.stderr'>;
export type SystemCommandCompletedEvent = RuntimeEventOf<'system.command.completed'>;
export type SystemCommandFailedEvent = RuntimeEventOf<'system.command.failed'>;
export type SystemCommandTerminatedEvent = RuntimeEventOf<'system.command.terminated'>;
export type SystemCommandPermissionPromptedEvent = RuntimeEventOf<'system.command.permission.prompted'>;
export type SystemCommandPermissionAllowedOnceEvent = RuntimeEventOf<'system.command.permission.allowed_once'>;
export type SystemCommandPermissionAllowedAndWhitelistedEvent = RuntimeEventOf<'system.command.permission.allowed_and_whitelisted'>;
export type SystemCommandPermissionRejectedEvent = RuntimeEventOf<'system.command.permission.rejected'>;
export type SystemCommandWhitelistUpdatedEvent = RuntimeEventOf<'system.command.whitelist.updated'>;
export type BridgeRuntimeUpdatedEvent = RuntimeEventOf<'bridge.runtime.updated'>;
export type BridgeJobUpdatedEvent = RuntimeEventOf<'bridge.job.updated'>;
export type BridgeJobUnrecoverableEvent = RuntimeEventOf<'bridge.job.unrecoverable'>;
