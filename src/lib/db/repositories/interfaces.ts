export type { TransactionRunner } from '@/lib/db/transaction-runner';

import type {
  UUIDv7,
  IsoDateString,
  AgentDocument,
  AgentDocumentType,
  AgentChangeLog,
  ApprovalStatus,
  ConversationSession,
  ConversationStatus,
  ConversationMessage,
  ConversationCheckpointSummary,
  MessageStatus,
  MemoryEntry,
  MemoryCategory,
  AgentRun,
  RunStatus,
  AgentRunStep,
  RunCheckpoint,
  CheckpointPhase,
  RuntimeEventLogRecord,
  SkillPackage,
  SkillSourceType,
  SkillLifecycleState,
  InstalledSkillRecord,
  SkillUpdateRecord,
  MarketplaceRepositorySource,
  MarketplaceRepositorySkillRef,
  MarketplaceSkillEmbeddingCache,
  RepositorySourceKind,
  SecretRecord,
  CredentialBinding,
  OAuthTokenRecord,
  ApprovalRequest,
  ApprovalDecisionRecord,
  ScheduledTask,
  ScheduledRun,
  ScheduledRunStatus,
  SyncOperation,
  SyncStatus,
  SyncChangeRecord,
  DeviceRecord,
  VoiceSession,
  VoiceSessionState,
  FilesystemHandleRecord,
  McpServerConfig,
  McpCapabilityCacheRecord,
  CommandWhitelistEntry,
} from '@/types';
import type { SkillDefinition, SkillDefinitionLifecycleStatus } from '@/types/skill-definition';
import type { SkillWorkspace, SkillWorkspaceStatus } from '@/types/skill-workspace';
import type { SkillWorkspaceArtifact, SkillWorkspaceArtifactStatus } from '@/types/skill-workspace';
import type { SkillWorkspaceApprovalRef } from '@/types/skill-workspace';
import type {
  WorkspaceRun,
  WorkspaceRunStatus,
  UserInputRequest,
  BridgeJobRef,
  WorkspaceRunCheckpoint,
  WorkspaceRunEvent,
} from '@/types/workspace-run';
import type { SkillVersion, SkillVersionStatus } from '@/types/skill-version';
import type { SkillInstance, SkillInstanceStatus } from '@/types/skill-instance';
import type { SecretBinding } from '@/types/secret-binding';
import type { InboxItemStateRecord } from '@/types/inbox';
import type { SkillNormalizationAuditRecord, SkillFamilyListItem, SkillFamilyDetailView } from '@/types/skill-read-models';

export interface Repository<T, K = string> {
  get(id: K): Promise<T | undefined>;
  getAll(): Promise<T[]>;
  put(entity: T): Promise<K>;
  bulkPut(entities: T[]): Promise<K[]>;
  delete(id: K): Promise<void>;
  count(): Promise<number>;
  clear(): Promise<void>;
}

export interface AgentDocumentRepository extends Repository<AgentDocument> {
  getByDocumentType(type: AgentDocumentType): Promise<AgentDocument[]>;
}

export interface ConversationSessionRepository extends Repository<ConversationSession> {
  getByStatus(status: ConversationStatus): Promise<ConversationSession[]>;
  listByLastMessageAt(status?: ConversationStatus): Promise<ConversationSession[]>;
}

export interface ConversationMessageRepository extends Repository<ConversationMessage> {
  getBySessionId(sessionId: UUIDv7): Promise<ConversationMessage[]>;
  getLatestBySessionId(sessionId: UUIDv7, limit: number): Promise<ConversationMessage[]>;
  getCountBySessionId(sessionId: UUIDv7): Promise<number>;
  getByStatus(status: MessageStatus): Promise<ConversationMessage[]>;
}

export interface CheckpointSummaryRepository extends Repository<ConversationCheckpointSummary> {
  getBySessionId(sessionId: UUIDv7): Promise<ConversationCheckpointSummary[]>;
}

export interface MemoryEntryRepository extends Repository<MemoryEntry> {
  getByCategory(category: MemoryCategory): Promise<MemoryEntry[]>;
  getByTags(tag: string): Promise<MemoryEntry[]>;
  getBySourceSession(sessionId: UUIDv7): Promise<MemoryEntry[]>;
  getAllEmbeddings(): Promise<Array<{ id: UUIDv7; embedding: Float32Array }>>;
  recordAccess(id: UUIDv7, now: IsoDateString): Promise<void>;
}

export interface AgentRunRepository extends Repository<AgentRun> {
  getBySessionId(sessionId: UUIDv7): Promise<AgentRun[]>;
  getByStatus(status: RunStatus): Promise<AgentRun[]>;
}

export interface AgentRunStepRepository extends Repository<AgentRunStep> {
  getByRunId(runId: UUIDv7): Promise<AgentRunStep[]>;
}

export interface RunCheckpointRepository extends Repository<RunCheckpoint> {
  getByRunId(runId: UUIDv7): Promise<RunCheckpoint[]>;
  getLatestByRunId(runId: UUIDv7): Promise<RunCheckpoint | undefined>;
  getBySessionId(sessionId: UUIDv7): Promise<RunCheckpoint[]>;
  getByPhase(phase: CheckpointPhase): Promise<RunCheckpoint[]>;
  deleteByRunId(runId: UUIDv7): Promise<void>;
}

export interface RuntimeEventLogRepository extends Repository<RuntimeEventLogRecord> {
  getByRunId(runId: UUIDv7): Promise<RuntimeEventLogRecord[]>;
  getByType(type: string): Promise<RuntimeEventLogRecord[]>;
  getByTimeRange(from: IsoDateString, to: IsoDateString): Promise<RuntimeEventLogRecord[]>;
}

export interface SkillPackageRepository extends Repository<SkillPackage> {
  getByLifecycleState(state: SkillLifecycleState): Promise<SkillPackage[]>;
  getBySourceType(type: SkillSourceType): Promise<SkillPackage[]>;
  getByAuthorshipOrigin(origin: 'user' | 'agent'): Promise<SkillPackage[]>;
}

export interface InstalledSkillRepository extends Repository<InstalledSkillRecord> {
  getBySkillSlug(slug: string, sourceRepositoryId: string): Promise<InstalledSkillRecord | undefined>;
  getBySourceRepositoryId(id: string): Promise<InstalledSkillRecord[]>;
}

export interface RepositorySourceRepository extends Repository<MarketplaceRepositorySource, string> {
  getByUrl(url: string): Promise<MarketplaceRepositorySource | undefined>;
  getEnabled(): Promise<MarketplaceRepositorySource[]>;
  getByKind(kind: RepositorySourceKind): Promise<MarketplaceRepositorySource[]>;
}

export interface SkillUpdateRecordRepository extends Repository<SkillUpdateRecord> {
  getBySkillId(skillId: UUIDv7): Promise<SkillUpdateRecord[]>;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface MarketplaceCachedMetaRepository extends Repository<MarketplaceRepositorySkillRef> {}

export interface MarketplaceSkillEmbeddingCacheRepository extends Repository<MarketplaceSkillEmbeddingCache> {
  getBySourceRepository(sourceRepositoryId: string): Promise<MarketplaceSkillEmbeddingCache[]>;
}

export interface SecretRecordRepository extends Repository<SecretRecord> {
  getByName(name: string): Promise<SecretRecord | undefined>;
}

export interface CredentialBindingRepository extends Repository<CredentialBinding> {
  getBySecretId(id: UUIDv7): Promise<CredentialBinding[]>;
  getByTarget(targetType: string, targetId: string): Promise<CredentialBinding[]>;
  getActive(): Promise<CredentialBinding[]>;
}

export interface OAuthTokenRepository extends Repository<OAuthTokenRecord> {
  getBySkillAndProvider(skillId: UUIDv7, providerId: string): Promise<OAuthTokenRecord | undefined>;
  getBySkillId(skillId: UUIDv7): Promise<OAuthTokenRecord[]>;
  deleteBySkillId(skillId: UUIDv7): Promise<void>;
}

export interface ApprovalRequestRepository extends Repository<ApprovalRequest> {
  getByRunId(runId: UUIDv7): Promise<ApprovalRequest[]>;
  getByStatus(status: ApprovalStatus): Promise<ApprovalRequest[]>;
  getPending(): Promise<ApprovalRequest[]>;
}

export interface ApprovalDecisionRepository extends Repository<ApprovalDecisionRecord> {
  getByRequestId(requestId: UUIDv7): Promise<ApprovalDecisionRecord[]>;
}

export interface ScheduledTaskRepository extends Repository<ScheduledTask> {
  getEnabled(): Promise<ScheduledTask[]>;
  getDueBy(timestamp: IsoDateString): Promise<ScheduledTask[]>;
}

export interface ScheduledRunRepository extends Repository<ScheduledRun> {
  getByTaskId(taskId: UUIDv7): Promise<ScheduledRun[]>;
  getByStatus(status: ScheduledRunStatus): Promise<ScheduledRun[]>;
}

export interface SyncOperationRepository extends Repository<SyncOperation> {
  getByStatus(status: SyncStatus): Promise<SyncOperation[]>;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DeviceRecordRepository extends Repository<DeviceRecord> {}

export interface SyncChangeRecordRepository extends Repository<SyncChangeRecord> {
  getUnsynced(): Promise<SyncChangeRecord[]>;
  getByEntityId(entityId: UUIDv7): Promise<SyncChangeRecord[]>;
  markSynced(ids: UUIDv7[]): Promise<void>;
  getSinceVersion(version: number): Promise<SyncChangeRecord[]>;
}

export interface VoiceSessionRepository extends Repository<VoiceSession> {
  getByConversationSessionId(sessionId: UUIDv7): Promise<VoiceSession[]>;
  getByStatus(status: VoiceSessionState): Promise<VoiceSession[]>;
}

export interface AgentChangeLogRepository extends Repository<AgentChangeLog> {
  getByDocumentId(documentId: UUIDv7): Promise<AgentChangeLog[]>;
  getByRunId(runId: UUIDv7): Promise<AgentChangeLog[]>;
  getByDocumentType(type: AgentDocumentType): Promise<AgentChangeLog[]>;
  getLatestByDocumentId(documentId: UUIDv7): Promise<AgentChangeLog | undefined>;
}

/**
 * Skill domain model repositories.
 *
 * Terminology — three independent version concepts:
 * - "skill version" (SkillVersion): a domain artifact — one immutable release of a skill's code + manifest.
 * - "schema version" (manifest.schemaVersion): the format version of the SkillManifest JSON structure.
 * - "migration version" (DB_VERSION / SCHEMA_VERSIONS in database.ts): the Dexie/IndexedDB schema migration sequence.
 *
 * These three evolve independently. A new skill version does not imply a DB migration,
 * and a DB migration does not imply a manifest schema change.
 *
 * Entity separation rationale:
 * - SkillDefinition: the family-level identity. One per logical skill. Owns the slug.
 * - SkillVersion: immutable snapshot. Multiple per definition. Owns code, manifest, config schema, secret requirements.
 * - SkillInstance: configured installation. Multiple per definition. Owns config values, selected version, default election.
 * - SecretBinding: instance-scoped. Binds a declared secret requirement to a vault entry.
 *   Instance-scoped because the same skill family may need different credentials per instance
 *   (e.g., personal vs work email accounts).
 *
 * Dexie is an adapter, not the domain source of truth. Domain services depend only on these
 * interfaces. Any storage backend can replace Dexie by implementing these interfaces and
 * the TransactionRunner interface, without changing domain models, services, or UI contracts.
 */

export interface SkillDefinitionRepository extends Repository<SkillDefinition> {
  getBySlug(workspaceId: string, slug: string): Promise<SkillDefinition | undefined>;
  getBySourceType(type: SkillSourceType): Promise<SkillDefinition[]>;
  getByLifecycleStatus(status: SkillDefinitionLifecycleStatus): Promise<SkillDefinition[]>;
  existsBySlug(workspaceId: string, slug: string): Promise<boolean>;
  /** Sets lifecycleStatus to 'archived' and stamps archivedAt/updatedAt. No-op if id not found or workspaceId mismatches. */
  archive(workspaceId: string, id: UUIDv7, archivedAt: IsoDateString): Promise<void>;
  /** Returns all definitions in the workspace, including archived. Archival filtering is a read-model concern. */
  listByWorkspace(workspaceId: string): Promise<SkillDefinition[]>;
}

export interface SkillVersionRepository extends Repository<SkillVersion> {
  getByDefinitionId(definitionId: UUIDv7): Promise<SkillVersion[]>;
  getLatestByDefinitionId(definitionId: UUIDv7): Promise<SkillVersion | undefined>;
  getByStatus(status: SkillVersionStatus): Promise<SkillVersion[]>;
  getByVersion(workspaceId: string, skillDefinitionId: UUIDv7, version: string): Promise<SkillVersion | undefined>;
  listBySkillDefinition(workspaceId: string, skillDefinitionId: UUIDv7): Promise<SkillVersion[]>;
  /** Changes status and stamps updatedAt. No-op if id not found or workspaceId mismatches. */
  updateStatus(workspaceId: string, id: UUIDv7, status: SkillVersionStatus): Promise<void>;
}

export interface SkillInstanceRepository extends Repository<SkillInstance> {
  getByDefinitionId(definitionId: UUIDv7): Promise<SkillInstance[]>;
  getByInstanceKey(workspaceId: string, key: string): Promise<SkillInstance | undefined>;
  getByStatus(status: SkillInstanceStatus): Promise<SkillInstance[]>;
  getDefaults(): Promise<SkillInstance[]>;
  listByWorkspace(workspaceId: string): Promise<SkillInstance[]>;
  listBySkillDefinition(workspaceId: string, skillDefinitionId: UUIDv7): Promise<SkillInstance[]>;
  /** Sets status to 'archived' and stamps archivedAt/updatedAt. No-op if id not found or workspaceId mismatches. */
  archive(workspaceId: string, id: UUIDv7, archivedAt: IsoDateString): Promise<void>;
  existsByInstanceKey(workspaceId: string, instanceKey: string): Promise<boolean>;
  /** Sets isDefault to false for all instances matching workspace + definition. Does not affect other workspaces or definitions. */
  unsetDefaultForSkillDefinition(workspaceId: string, skillDefinitionId: UUIDv7): Promise<void>;
}

export interface SecretBindingRepository extends Repository<SecretBinding> {
  getByInstanceId(instanceId: UUIDv7): Promise<SecretBinding[]>;
  getByRequirementKey(instanceId: UUIDv7, key: string): Promise<SecretBinding | undefined>;
  listBySkillInstance(workspaceId: string, skillInstanceId: UUIDv7): Promise<SecretBinding[]>;
  upsert(binding: SecretBinding): Promise<void>;
  /** Removes the binding matching workspace + instance + requirement key. No-op if no match found. */
  deleteByRequirementKey(workspaceId: string, skillInstanceId: UUIDv7, requirementKey: string): Promise<void>;
  deleteBySkillInstance(workspaceId: string, skillInstanceId: UUIDv7): Promise<void>;
}

export interface FilesystemHandleRepository extends Repository<FilesystemHandleRecord> {
  getBySkillId(skillId: UUIDv7): Promise<FilesystemHandleRecord[]>;
  grantToSkill(handleId: UUIDv7, skillId: UUIDv7): Promise<void>;
  revokeFromSkill(handleId: UUIDv7, skillId: UUIDv7): Promise<void>;
  deleteBySkillId(skillId: UUIDv7): Promise<void>;
}

export interface SkillNormalizationAuditRepository extends Repository<SkillNormalizationAuditRecord> {
  listByWorkspace(workspaceId: string): Promise<SkillNormalizationAuditRecord[]>;
  listByCanonicalDefinitionId(canonicalSkillDefinitionId: UUIDv7): Promise<SkillNormalizationAuditRecord[]>;
}

export interface SkillReadRepository {
  listSkillFamilies(workspaceId: string): Promise<SkillFamilyListItem[]>;
  getSkillFamilyDetail(workspaceId: string, definitionId: UUIDv7): Promise<SkillFamilyDetailView | null>;
}

export interface McpServerConfigRepository extends Repository<McpServerConfig> {
  getByName(name: string): Promise<McpServerConfig | undefined>;
  getEnabled(): Promise<McpServerConfig[]>;
}

export interface McpCapabilityCacheRepository extends Repository<McpCapabilityCacheRecord> {
  getByServerId(serverId: UUIDv7): Promise<McpCapabilityCacheRecord | undefined>;
  deleteByServerId(serverId: UUIDv7): Promise<void>;
}

export interface CommandWhitelistRepository extends Repository<CommandWhitelistEntry> {
  getByCommand(command: string): Promise<CommandWhitelistEntry | undefined>;
}

export interface SkillWorkspaceRepository extends Repository<SkillWorkspace> {
  getBySkillId(skillId: UUIDv7): Promise<SkillWorkspace[]>;
  getByStatus(status: SkillWorkspaceStatus): Promise<SkillWorkspace[]>;
  getByName(skillId: UUIDv7, name: string): Promise<SkillWorkspace | undefined>;
}

export interface SkillWorkspaceArtifactRepository extends Repository<SkillWorkspaceArtifact> {
  getByWorkspaceId(workspaceId: UUIDv7): Promise<SkillWorkspaceArtifact[]>;
  getByStatus(status: SkillWorkspaceArtifactStatus): Promise<SkillWorkspaceArtifact[]>;
  getBySkillId(skillId: UUIDv7): Promise<SkillWorkspaceArtifact[]>;
  /** Walk parentArtifactId chain, returning oldest-first. */
  getVersionChain(artifactId: UUIDv7): Promise<SkillWorkspaceArtifact[]>;
  /** Return the non-superseded artifact with the highest version for the given type. */
  getLatestVersion(workspaceId: UUIDv7, type: string): Promise<SkillWorkspaceArtifact | undefined>;
  /** Mark current artifact as superseded, save new with correct parentArtifactId and version. */
  supersede(currentId: UUIDv7, newArtifact: SkillWorkspaceArtifact): Promise<SkillWorkspaceArtifact>;
}

export interface SkillWorkspaceApprovalRefRepository extends Repository<SkillWorkspaceApprovalRef> {
  getByWorkspaceId(workspaceId: UUIDv7): Promise<SkillWorkspaceApprovalRef[]>;
  getByApprovalId(approvalId: UUIDv7): Promise<SkillWorkspaceApprovalRef[]>;
}

export interface WorkspaceRunRepository extends Repository<WorkspaceRun> {
  listByWorkspace(workspaceId: UUIDv7): Promise<WorkspaceRun[]>;
  listByStatus(status: WorkspaceRunStatus): Promise<WorkspaceRun[]>;
  listActive(workspaceId: UUIDv7): Promise<WorkspaceRun[]>;
  getActiveByWorkspace(workspaceId: UUIDv7): Promise<WorkspaceRun | undefined>;
  /** Find a terminal run with unresolved dirty state (dirty && reviewRequired). */
  getUnresolvedDirtyByWorkspace(workspaceId: UUIDv7): Promise<WorkspaceRun | undefined>;
}

export interface UserInputRequestRepository extends Repository<UserInputRequest> {
  listByRun(runId: UUIDv7): Promise<UserInputRequest[]>;
  listByWorkspace(workspaceId: UUIDv7): Promise<UserInputRequest[]>;
  listPendingByRun(runId: UUIDv7): Promise<UserInputRequest[]>;
}

export interface BridgeJobRefRepository extends Repository<BridgeJobRef> {
  listByRun(runId: UUIDv7): Promise<BridgeJobRef[]>;
  listByWorkspace(workspaceId: UUIDv7): Promise<BridgeJobRef[]>;
  listActiveByRun(runId: UUIDv7): Promise<BridgeJobRef[]>;
  getByBridgeRunId(bridgeRunId: string): Promise<BridgeJobRef | undefined>;
}

export interface WorkspaceRunCheckpointRepository extends Repository<WorkspaceRunCheckpoint> {
  listByRun(runId: UUIDv7): Promise<WorkspaceRunCheckpoint[]>;
  getLatestByRun(runId: UUIDv7): Promise<WorkspaceRunCheckpoint | undefined>;
}

export interface WorkspaceRunEventRepository extends Repository<WorkspaceRunEvent> {
  listByRun(runId: UUIDv7): Promise<WorkspaceRunEvent[]>;
  listRecentByWorkspace(workspaceId: UUIDv7, limit?: number): Promise<WorkspaceRunEvent[]>;
}

export interface McpServerExposureConfig {
  id: UUIDv7;
  allowedToolNames: string[];
  allowedResourceUris: string[];
  updatedAt: IsoDateString;
}

export interface InboxItemStateRepository {
  getAll(): Promise<InboxItemStateRecord[]>;
  put(record: InboxItemStateRecord): Promise<void>;
  delete(id: string): Promise<void>;
  /** Bulk-delete stale records whose IDs are no longer in the active set. */
  pruneExcept(activeIds: string[]): Promise<void>;
}

export interface McpServerExposureConfigRepository extends Repository<McpServerExposureConfig> {
  getActive(): Promise<McpServerExposureConfig | undefined>;
}
