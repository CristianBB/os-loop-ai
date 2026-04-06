import Dexie, { type Table } from 'dexie';
import type {
  AgentDocument,
  ConversationSession,
  ConversationMessage,
  ConversationCheckpointSummary,
  MemoryEntry,
  AgentRun,
  AgentRunStep,
  RuntimeEventLogRecord,
  RunCheckpoint,
  SkillPackage,
  InstalledSkillRecord,
  SkillUpdateRecord,
  MarketplaceRepositorySkillRef,
  MarketplaceRepositorySource,
  MarketplaceSkillEmbeddingCache,
  SecretRecord,
  CredentialBinding,
  ApprovalRequest,
  ApprovalDecisionRecord,
  ScheduledTask,
  ScheduledRun,
  SyncOperation,
  DeviceRecord,
  VoiceSession,
  AgentChangeLog,
  SyncChangeRecord,
  OAuthTokenRecord,
  FilesystemHandleRecord,
  McpServerConfig,
  McpCapabilityCacheRecord,
} from '@/types';
import type { CommandWhitelistEntry } from '@/types';
import type { InboxItemStateRecord } from '@/types/inbox';
import type { McpServerExposureConfig } from './repositories/interfaces';
import type {
  SkillDefinitionRecord,
  SkillVersionRecord,
  SkillInstanceRecord,
  SecretBindingRecord,
  SkillNormalizationAuditRecordRow,
} from './records/skill-records';
import type {
  SkillWorkspaceRecord,
  SkillWorkspaceArtifactRecord,
  SkillWorkspaceApprovalRefRecord,
} from './records/skill-workspace-records';
import type {
  WorkspaceRunRecord,
  UserInputRequestRecord,
  BridgeJobRefRecord,
  WorkspaceRunCheckpointRecord,
  WorkspaceRunEventRecord,
} from './records/workspace-run-records';
import { SCHEMA_VERSIONS } from './schema';
import { MIGRATIONS } from './migrations';

export class AppDatabase extends Dexie {
  agentDocuments!: Table<AgentDocument, string>;
  conversationSessions!: Table<ConversationSession, string>;
  conversationMessages!: Table<ConversationMessage, string>;
  checkpointSummaries!: Table<ConversationCheckpointSummary, string>;
  memoryEntries!: Table<MemoryEntry, string>;
  agentRuns!: Table<AgentRun, string>;
  agentRunSteps!: Table<AgentRunStep, string>;
  runtimeEventLogs!: Table<RuntimeEventLogRecord, string>;
  runCheckpoints!: Table<RunCheckpoint, string>;
  skillPackages!: Table<SkillPackage, string>;
  installedSkillRecords!: Table<InstalledSkillRecord, string>;
  skillUpdateRecords!: Table<SkillUpdateRecord, string>;
  marketplaceCachedMeta!: Table<MarketplaceRepositorySkillRef, string>;
  repositorySources!: Table<MarketplaceRepositorySource, string>;
  secretRecords!: Table<SecretRecord, string>;
  credentialBindings!: Table<CredentialBinding, string>;
  approvalRequests!: Table<ApprovalRequest, string>;
  approvalDecisions!: Table<ApprovalDecisionRecord, string>;
  scheduledTasks!: Table<ScheduledTask, string>;
  scheduledRuns!: Table<ScheduledRun, string>;
  syncOperations!: Table<SyncOperation, string>;
  deviceRecords!: Table<DeviceRecord, string>;
  voiceSessions!: Table<VoiceSession, string>;
  agentChangeLogs!: Table<AgentChangeLog, string>;
  syncChangeRecords!: Table<SyncChangeRecord, string>;
  oauthTokens!: Table<OAuthTokenRecord, string>;
  skillDefinitions!: Table<SkillDefinitionRecord, string>;
  skillVersions!: Table<SkillVersionRecord, string>;
  skillInstances!: Table<SkillInstanceRecord, string>;
  secretBindings!: Table<SecretBindingRecord, string>;
  skillNormalizationAudits!: Table<SkillNormalizationAuditRecordRow, string>;
  filesystemHandles!: Table<FilesystemHandleRecord, string>;
  mcpServerConfigs!: Table<McpServerConfig, string>;
  mcpCapabilityCache!: Table<McpCapabilityCacheRecord, string>;
  mcpServerExposureConfigs!: Table<McpServerExposureConfig, string>;
  commandWhitelistEntries!: Table<CommandWhitelistEntry, string>;
  skillWorkspaces!: Table<SkillWorkspaceRecord, string>;
  skillWorkspaceArtifacts!: Table<SkillWorkspaceArtifactRecord, string>;
  skillWorkspaceApprovalRefs!: Table<SkillWorkspaceApprovalRefRecord, string>;
  workspaceRuns!: Table<WorkspaceRunRecord, string>;
  userInputRequests!: Table<UserInputRequestRecord, string>;
  bridgeJobRefs!: Table<BridgeJobRefRecord, string>;
  workspaceRunCheckpoints!: Table<WorkspaceRunCheckpointRecord, string>;
  workspaceRunEvents!: Table<WorkspaceRunEventRecord, string>;
  marketplaceSkillEmbeddings!: Table<MarketplaceSkillEmbeddingCache, string>;
  inboxItemStates!: Table<InboxItemStateRecord, string>;

  constructor(name = 'os-loop-ai') {
    super(name);

    for (const [versionNum, tables] of Object.entries(SCHEMA_VERSIONS)) {
      const v = Number(versionNum);
      const schema = this.version(v).stores(tables);
      if (MIGRATIONS[v]) {
        schema.upgrade(MIGRATIONS[v]);
      }
    }
  }
}

let instance: AppDatabase | null = null;

export function getDatabase(name?: string): AppDatabase {
  if (!instance) {
    instance = new AppDatabase(name);
  }
  return instance;
}

export function resetDatabase(): void {
  instance = null;
}
