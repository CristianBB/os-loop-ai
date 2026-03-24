// Interfaces
export type {
  Repository,
  AgentDocumentRepository,
  ConversationSessionRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
  MemoryEntryRepository,
  AgentRunRepository,
  AgentRunStepRepository,
  RuntimeEventLogRepository,
  SkillPackageRepository,
  SkillDraftRepository,
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  SecretRecordRepository,
  CredentialBindingRepository,
  OAuthTokenRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
  ScheduledTaskRepository,
  ScheduledRunRepository,
  SyncOperationRepository,
  DeviceRecordRepository,
  SyncChangeRecordRepository,
} from './interfaces';

// Base
export { DexieRepository } from './base.repository';

// Implementations
export { DexieAgentDocumentRepository } from './agent-document.repository';
export {
  DexieConversationSessionRepository,
  DexieConversationMessageRepository,
  DexieCheckpointSummaryRepository,
} from './conversation.repository';
export { DexieMemoryEntryRepository } from './memory.repository';
export {
  DexieAgentRunRepository,
  DexieAgentRunStepRepository,
  DexieRuntimeEventLogRepository,
} from './runtime.repository';
export { DexieSkillPackageRepository, DexieSkillDraftRepository } from './skill.repository';
export {
  DexieInstalledSkillRepository,
  DexieMarketplaceCachedMetaRepository,
  DexieSkillUpdateRecordRepository,
} from './marketplace.repository';
export { DexieSecretRecordRepository, DexieCredentialBindingRepository } from './vault.repository';
export { DexieOAuthTokenRepository } from './oauth-token.repository';
export {
  DexieApprovalRequestRepository,
  DexieApprovalDecisionRepository,
} from './approval.repository';
export {
  DexieScheduledTaskRepository,
  DexieScheduledRunRepository,
} from './scheduler.repository';
export {
  DexieSyncOperationRepository,
  DexieDeviceRecordRepository,
  DexieSyncChangeRecordRepository,
} from './sync.repository';
