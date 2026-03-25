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
} from '@/types';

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
