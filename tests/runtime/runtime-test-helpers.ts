import type {
  IsoDateString,
  UUIDv7,
  AgentRun,
  AgentRunStep,
  RunStatus,
  RunTrigger,
  AgentDecision,
  ExecutionResult,
  PlannerContext,
  ConversationMessage,
  ConversationCheckpointSummary,
  MemoryEntry,
  MemoryCategory,
  MemorySensitivity,
  RuntimeEventLogRecord,
  RespondDecision,
  ToolDecision,
  SkillDecision,
  MemoryWriteDecision,
  ConversationCompactionDecision,
  MarketplaceSearchDecision,
  SkillGenerateLocalDecision,
  SkillInstallDecision,
  SkillUpdateLocalDecision,
  SelfModifyDocumentDecision,
  RequestApprovalDecision,
  FinalizeRunDecision,
  ToolExecutionResultEntry,
  SkillExecutionResultEntry,
  MarketplaceSearchResultEntry,
  SkillInstallResult,
  SkillGenerateLocalResult,
  SkillUpdateLocalResult,
  SelfModifyDocumentResult,
  PolicySet,
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  UserModel,
  AgentSettings,
  BootDefinition,
  BootstrapDefinition,
  LlmProvider,
  LlmProviderCapabilities,
  LlmTextChunk,
  EmbeddingProvider,
  ApprovalRequest,
  ApprovalDecisionRecord,
  ApprovalStatus,
  AgentChangeLog,
  AgentDocument,
  AgentDocumentType,
} from '@/types';
import type { AgentStateBundle } from '@/lib/agent/types';
import type {
  AgentRunRepository,
  AgentRunStepRepository,
  RuntimeEventLogRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
  MemoryEntryRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
  AgentChangeLogRepository,
  AgentDocumentRepository,
} from '@/lib/db/repositories/interfaces';

// Re-export from existing helpers
export { makeId, ts, ts2 } from '../db/db-test-helpers';
export {
  makePlannerContext,
  makeUserMessage,
  makeAssistantMessage,
} from '../providers/provider-test-helpers';

const DEFAULT_TS = '2025-01-15T10:30:00.000Z' as IsoDateString;

// ─── Agent State Bundle ───

export function makeAgentProfile(overrides: Partial<AgentProfile> = {}): AgentProfile {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000010' as UUIDv7,
    documentType: 'agent_profile',
    name: 'Test Agent',
    avatarUrl: null,
    bio: 'A test agent for unit testing.',
    displayPreferences: null,
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeIdentityDefinition(
  overrides: Partial<IdentityDefinition> = {},
): IdentityDefinition {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000011' as UUIDv7,
    documentType: 'identity_definition',
    traits: ['helpful', 'precise'],
    roleDefinition: 'General assistant',
    behavioralAnchors: ['Answer questions accurately'],
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeSoulDefinition(overrides: Partial<SoulDefinition> = {}): SoulDefinition {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000012' as UUIDv7,
    documentType: 'soul_definition',
    principles: ['Be truthful'],
    values: ['Integrity'],
    ethicalBoundaries: ['Never deceive'],
    toneGuidelines: ['Friendly and professional'],
    personalityConstraints: ['Stay focused'],
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeUserModel(overrides: Partial<UserModel> = {}): UserModel {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000013' as UUIDv7,
    documentType: 'user_model',
    preferences: { language: 'en' },
    context: { role: 'developer' },
    communicationPatterns: ['concise'],
    expertiseAreas: ['programming'],
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makePolicySet(overrides: Partial<PolicySet> = {}): PolicySet {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000014' as UUIDv7,
    documentType: 'policy_set',
    memoryAcceptanceThresholds: { user: 0.8 },
    toolApprovalRequirements: {},
    dataSensitivityClassifications: {},
    autonomyLimits: {},
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeAgentSettings(overrides: Partial<AgentSettings> = {}): AgentSettings {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000015' as UUIDv7,
    documentType: 'agent_settings',
    defaultProvider: 'openai',
    model: 'gpt-4o',
    temperature: 0.7,
    maxTokens: 4096,
    voiceSettings: null,
    compactionThresholds: { maxTurns: 40, maxTokenBudget: 100000, preserveRecentTurns: 10 },
    defaultModelPerProvider: { openai: 'gpt-4o', gemini: 'gemini-1.5-pro', claude: 'claude-sonnet-4-20250514' },
    preferredLanguage: 'en',
    memoryRetrievalLimits: { maxResults: 10, minRelevanceScore: 0.5 },
    uiPreferences: { theme: 'system', compactMode: false },
    syncPreferences: { enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300_000, deviceName: null },
    marketplacePreferences: { autoUpdateInstalled: true, allowPrerelease: false },
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeBootDefinition(overrides: Partial<BootDefinition> = {}): BootDefinition {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000016' as UUIDv7,
    documentType: 'boot_definition',
    systemPromptPreamble: 'You are OS Loop AI.',
    mandatoryContextInjection: [],
    startupBehaviors: [],
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeBootstrapDefinition(
  overrides: Partial<BootstrapDefinition> = {},
): BootstrapDefinition {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000017' as UUIDv7,
    documentType: 'bootstrap_definition',
    onboardingFlow: {},
    initialDocumentPopulation: {},
    defaultSkillInstallation: [],
    completed: true,
    completedAt: DEFAULT_TS,
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeAgentStateBundle(
  overrides: Partial<AgentStateBundle> = {},
): AgentStateBundle {
  return {
    profile: makeAgentProfile(),
    identity: makeIdentityDefinition(),
    soul: makeSoulDefinition(),
    userModel: makeUserModel(),
    policySet: makePolicySet(),
    settings: makeAgentSettings(),
    bootDefinition: makeBootDefinition(),
    bootstrapDefinition: makeBootstrapDefinition(),
    ...overrides,
  };
}

// ─── Decision Factories ───

export function makeRespondDecision(content = 'Hello!'): RespondDecision {
  return { type: 'respond', content };
}

export function makeToolDecision(
  toolId = 'web_search',
  args: Record<string, unknown> = { query: 'test' },
): ToolDecision {
  return { type: 'tool', toolId, args };
}

export function makeSkillDecision(
  skillId = 'summarize',
  args: Record<string, unknown> = { text: 'hello' },
): SkillDecision {
  return { type: 'skill', skillId, args };
}

export function makeMemoryWriteDecision(
  category: MemoryCategory = 'episodic',
  content = 'User prefers concise answers.',
): MemoryWriteDecision {
  return { type: 'memory_write', category, content, metadata: {} };
}

export function makeConversationCompactDecision(): ConversationCompactionDecision {
  return { type: 'conversation_compact' };
}

export function makeMarketplaceSearchDecision(query = 'summarization'): MarketplaceSearchDecision {
  return { type: 'marketplace_search', query, filters: null };
}

export function makeSkillInstallDecision(sourceRepositoryId = 'src-repo-1', skillSlug = 'mp-skill-1'): SkillInstallDecision {
  return { type: 'skill_install', sourceRepositoryId, skillSlug };
}

export function makeSkillGenerateLocalDecision(
  description = 'Generate a summarization skill',
): SkillGenerateLocalDecision {
  return { type: 'skill_generate_local', description, constraints: [] };
}

export function makeSkillUpdateLocalDecision(
  skillId = 'skill-1',
): SkillUpdateLocalDecision {
  return { type: 'skill_update_local', skillId, changes: { version: '1.1.0' } };
}

export function makeSelfModifyDocumentDecision(): SelfModifyDocumentDecision {
  return {
    type: 'self_modify_document',
    documentType: 'user_model',
    patch: { preferences: { theme: 'dark' } },
  };
}

export function makeRequestApprovalDecision(
  action = 'modify user model',
  reason = 'Requires user consent',
): RequestApprovalDecision {
  return { type: 'request_approval', action, reason, options: ['approve', 'deny'] };
}

export function makeFinalizeRunDecision(): FinalizeRunDecision {
  return { type: 'finalize_run' };
}

// ─── Stub Repositories ───

export class StubAgentRunRepository implements AgentRunRepository {
  private store = new Map<string, AgentRun>();

  async get(id: string): Promise<AgentRun | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<AgentRun[]> {
    return [...this.store.values()];
  }
  async put(entity: AgentRun): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: AgentRun[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getBySessionId(sessionId: UUIDv7): Promise<AgentRun[]> {
    return [...this.store.values()].filter((r) => r.sessionId === sessionId);
  }
  async getByStatus(status: RunStatus): Promise<AgentRun[]> {
    return [...this.store.values()].filter((r) => r.status === status);
  }
}

export class StubAgentRunStepRepository implements AgentRunStepRepository {
  private store = new Map<string, AgentRunStep>();

  async get(id: string): Promise<AgentRunStep | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<AgentRunStep[]> {
    return [...this.store.values()];
  }
  async put(entity: AgentRunStep): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: AgentRunStep[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getByRunId(runId: UUIDv7): Promise<AgentRunStep[]> {
    return [...this.store.values()].filter((s) => s.runId === runId);
  }
}

export class StubRuntimeEventLogRepository implements RuntimeEventLogRepository {
  private store = new Map<string, RuntimeEventLogRecord>();

  async get(id: string): Promise<RuntimeEventLogRecord | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<RuntimeEventLogRecord[]> {
    return [...this.store.values()];
  }
  async put(entity: RuntimeEventLogRecord): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: RuntimeEventLogRecord[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getByRunId(runId: UUIDv7): Promise<RuntimeEventLogRecord[]> {
    return [...this.store.values()].filter((r) => r.runId === runId);
  }
  async getByType(type: string): Promise<RuntimeEventLogRecord[]> {
    return [...this.store.values()].filter((r) => r.type === type);
  }
  async getByTimeRange(from: IsoDateString, to: IsoDateString): Promise<RuntimeEventLogRecord[]> {
    return [...this.store.values()].filter(
      (r) => r.timestamp >= from && r.timestamp <= to,
    );
  }
}

export class StubConversationMessageRepository implements ConversationMessageRepository {
  private store = new Map<string, ConversationMessage>();

  async get(id: string): Promise<ConversationMessage | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<ConversationMessage[]> {
    return [...this.store.values()];
  }
  async put(entity: ConversationMessage): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: ConversationMessage[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getBySessionId(sessionId: UUIDv7): Promise<ConversationMessage[]> {
    return [...this.store.values()].filter((m) => m.sessionId === sessionId);
  }
  async getLatestBySessionId(sessionId: UUIDv7, limit: number): Promise<ConversationMessage[]> {
    const msgs = await this.getBySessionId(sessionId);
    return msgs.slice(-limit);
  }
  async getCountBySessionId(sessionId: UUIDv7): Promise<number> {
    return (await this.getBySessionId(sessionId)).length;
  }
}

export class StubCheckpointSummaryRepository implements CheckpointSummaryRepository {
  private store = new Map<string, ConversationCheckpointSummary>();

  async get(id: string): Promise<ConversationCheckpointSummary | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<ConversationCheckpointSummary[]> {
    return [...this.store.values()];
  }
  async put(entity: ConversationCheckpointSummary): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: ConversationCheckpointSummary[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getBySessionId(sessionId: UUIDv7): Promise<ConversationCheckpointSummary[]> {
    return [...this.store.values()].filter((c) => c.sessionId === sessionId);
  }
}

export class StubMemoryEntryRepository implements MemoryEntryRepository {
  private store = new Map<string, MemoryEntry>();

  async get(id: string): Promise<MemoryEntry | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<MemoryEntry[]> {
    return [...this.store.values()];
  }
  async put(entity: MemoryEntry): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: MemoryEntry[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getByCategory(category: MemoryCategory): Promise<MemoryEntry[]> {
    return [...this.store.values()].filter((m) => m.category === category);
  }
  async getByTags(tag: string): Promise<MemoryEntry[]> {
    return [...this.store.values()].filter((m) => m.tags.includes(tag));
  }
  async getBySourceSession(sessionId: UUIDv7): Promise<MemoryEntry[]> {
    return [...this.store.values()].filter((m) => m.sourceSessionId === sessionId);
  }
  async getAllEmbeddings(): Promise<Array<{ id: UUIDv7; embedding: Float32Array }>> {
    return [...this.store.values()].map((m) => ({ id: m.id, embedding: m.embedding }));
  }
  async recordAccess(id: UUIDv7, now: IsoDateString): Promise<void> {
    const entry = this.store.get(id);
    if (entry) {
      this.store.set(id, {
        ...entry,
        accessCount: entry.accessCount + 1,
        lastAccessedAt: now,
      });
    }
  }
}

// ─── Runtime Capability Snapshot Factory ───

import type { RuntimeCapabilitySnapshot } from '@/lib/runtime/runtime-capability-snapshot';

export function makeRuntimeCapabilitySnapshot(
  overrides: Partial<RuntimeCapabilitySnapshot> = {},
): RuntimeCapabilitySnapshot {
  return {
    llmProvider: { name: 'LLM Provider', state: 'active', detail: 'Stub Provider gpt-4o (128,000 context, streaming, function calling)' },
    voice: { name: 'Voice', state: 'not_configured', detail: 'Voice features available with providers that support them.' },
    memory: { name: 'Memory', state: 'active', detail: 'Persistent memory system ready, no entries yet' },
    vault: { name: 'Vault', state: 'active', detail: 'Encrypted storage available, no secrets stored yet' },
    scheduler: { name: 'Scheduler', state: 'active', detail: 'Background task scheduling available' },
    marketplace: { name: 'Marketplace', state: 'active', detail: 'Skill discovery and installation available' },
    sync: { name: 'Sync', state: 'not_configured', detail: 'Cross-device sync available but disabled. Enable in Settings.' },
    tools: [{ name: 'local_datetime', description: 'Returns current date/time' }],
    skills: [],
    onboardingStage: 'onboarding_complete',
    locale: 'en',
    pendingApprovalCount: 0,
    ...overrides,
  };
}

// ─── Stub LLM Provider ───

export class StubLlmProvider implements LlmProvider {
  readonly id = 'stub';
  readonly name = 'Stub Provider';
  readonly capabilities: LlmProviderCapabilities = {
    streaming: true,
    functionCalling: true,
    vision: false,
    maxContextTokens: 128000,
  };

  private callIndex = 0;
  private decisionBatches: AgentDecision[][];
  public capturedContexts: PlannerContext[] = [];

  constructor(decisionBatches: AgentDecision[][]) {
    this.decisionBatches = decisionBatches;
  }

  async *generateStream(_context: PlannerContext): AsyncGenerator<LlmTextChunk> {
    yield { content: 'stub response', done: true };
  }

  async generateDecisions(context: PlannerContext): Promise<AgentDecision[]> {
    this.capturedContexts.push(context);
    const batch = this.decisionBatches[this.callIndex];
    if (!batch) {
      return [{ type: 'finalize_run' }];
    }
    this.callIndex++;
    return batch;
  }
}

// ─── Stub Embedding Provider ───

export class StubEmbeddingProvider implements EmbeddingProvider {
  readonly model = 'Xenova/all-MiniLM-L6-v2';
  readonly dimensions = 384;

  async embed(_text: string): Promise<Float32Array> {
    return new Float32Array(384).fill(0.1);
  }

  async embedBatch(texts: string[]): Promise<Float32Array[]> {
    return texts.map(() => new Float32Array(384).fill(0.1));
  }
}

// ─── Stub Decision Handler ───

export interface DecisionHandlerCalls {
  tool: ToolDecision[];
  skill: SkillDecision[];
  marketplaceSearch: MarketplaceSearchDecision[];
  skillInstall: SkillInstallDecision[];
  skillGenerateLocal: SkillGenerateLocalDecision[];
  skillUpdateLocal: SkillUpdateLocalDecision[];
  selfModifyDocument: SelfModifyDocumentDecision[];
}

export interface DecisionHandler {
  handleTool(d: ToolDecision): Promise<ToolExecutionResultEntry>;
  handleSkill(d: SkillDecision): Promise<SkillExecutionResultEntry>;
  handleMarketplaceSearch(d: MarketplaceSearchDecision): Promise<MarketplaceSearchResultEntry>;
  handleSkillInstall(d: SkillInstallDecision): Promise<SkillInstallResult>;
  handleSkillGenerateLocal(d: SkillGenerateLocalDecision): Promise<SkillGenerateLocalResult>;
  handleSkillUpdateLocal(d: SkillUpdateLocalDecision): Promise<SkillUpdateLocalResult>;
  handleSelfModifyDocument(d: SelfModifyDocumentDecision): Promise<SelfModifyDocumentResult>;
}

export function createStubDecisionHandler(): {
  handler: DecisionHandler;
  calls: DecisionHandlerCalls;
} {
  const calls: DecisionHandlerCalls = {
    tool: [],
    skill: [],
    marketplaceSearch: [],
    skillInstall: [],
    skillGenerateLocal: [],
    skillUpdateLocal: [],
    selfModifyDocument: [],
  };

  const handler: DecisionHandler = {
    async handleTool(d) {
      calls.tool.push(d);
      return { type: 'tool', toolId: d.toolId, result: { ok: true }, error: null, duration: 50 };
    },
    async handleSkill(d) {
      calls.skill.push(d);
      return { type: 'skill', skillId: d.skillId, result: { ok: true }, error: null, duration: 100 };
    },
    async handleMarketplaceSearch(d) {
      calls.marketplaceSearch.push(d);
      return { type: 'marketplace_search', resultCount: 1, results: [{ sourceRepositoryId: 'src-1', skillSlug: 'r1', title: 'Result', shortDescription: 'A result', sourceRepositoryUrl: 'https://repo.example.com' }], sourcesSummary: [{ sourceId: 'src-1', sourceLabel: 'Test Repo', status: 'success', resultCount: 1 }] };
    },
    async handleSkillInstall(d) {
      calls.skillInstall.push(d);
      return { type: 'skill_install', skillId: '01942e8f-8e3a-7000-8000-000000000090' as UUIDv7, version: '1.0.0', sourceRepositoryId: 'src-repo-1', sourceRepositoryUrl: 'https://repo.example.com' };
    },
    async handleSkillGenerateLocal(d) {
      calls.skillGenerateLocal.push(d);
      return { type: 'skill_generate_local', skillId: '01942e8f-8e3a-7000-8000-000000000091' as UUIDv7, skillName: 'generated-skill' };
    },
    async handleSkillUpdateLocal(d) {
      calls.skillUpdateLocal.push(d);
      return { type: 'skill_update_local', skillId: d.skillId, newVersion: '1.1.0' };
    },
    async handleSelfModifyDocument(d) {
      calls.selfModifyDocument.push(d);
      return { type: 'self_modify_document', documentType: d.documentType, newVersion: 2 };
    },
  };

  return { handler, calls };
}

// ─── ID Generator for sequential IDs ───

export function makeSequentialIdGen(): () => UUIDv7 {
  let counter = 0;
  return () => `01942e8f-8e3a-7000-8000-${String(++counter).padStart(12, '0')}` as UUIDv7;
}

export function makeTimestampGen(base = DEFAULT_TS): () => IsoDateString {
  return () => base;
}

// ─── Stub Approval & ChangeLog Repositories ───

export class StubApprovalRequestRepository implements ApprovalRequestRepository {
  private store = new Map<string, ApprovalRequest>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: ApprovalRequest) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: ApprovalRequest[]) { return Promise.all(entities.map(e => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByRunId(runId: UUIDv7) { return [...this.store.values()].filter(r => r.runId === runId); }
  async getByStatus(status: ApprovalStatus) { return [...this.store.values()].filter(r => r.status === status); }
  async getPending() { return this.getByStatus('pending'); }
}

export class StubApprovalDecisionRepository implements ApprovalDecisionRepository {
  private store = new Map<string, ApprovalDecisionRecord>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: ApprovalDecisionRecord) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: ApprovalDecisionRecord[]) { return Promise.all(entities.map(e => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByRequestId(requestId: UUIDv7) { return [...this.store.values()].filter(d => d.requestId === requestId); }
}

export class StubAgentChangeLogRepository implements AgentChangeLogRepository {
  private store = new Map<string, AgentChangeLog>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: AgentChangeLog) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: AgentChangeLog[]) { return Promise.all(entities.map(e => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByDocumentId(documentId: UUIDv7) { return [...this.store.values()].filter(c => c.documentId === documentId); }
  async getByRunId(runId: UUIDv7) { return [...this.store.values()].filter(c => c.runId === runId); }
  async getByDocumentType(type: AgentDocumentType) { return [...this.store.values()].filter(c => c.documentType === type); }
  async getLatestByDocumentId(documentId: UUIDv7) {
    const entries = [...this.store.values()].filter(c => c.documentId === documentId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return entries.length > 0 ? entries[entries.length - 1] : undefined;
  }
}

export class StubAgentDocumentRepository implements AgentDocumentRepository {
  private store = new Map<string, AgentDocument>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: AgentDocument) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: AgentDocument[]) { return Promise.all(entities.map(e => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByDocumentType(type: AgentDocumentType) { return [...this.store.values()].filter(d => d.documentType === type); }
}

// ─── Factory Functions ───

export function makeApprovalRequest(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    sessionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    action: 'self_modify_document: user_model',
    reason: 'Self-modification requires user approval',
    options: ['approve', 'deny'],
    status: 'pending',
    gatedDecision: { type: 'self_modify_document', documentType: 'user_model', patch: { preferences: { theme: 'dark' } } },
    requestedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeApprovalDecisionRecord(overrides: Partial<ApprovalDecisionRecord> = {}): ApprovalDecisionRecord {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000081' as UUIDv7,
    requestId: '01942e8f-8e3a-7000-8000-000000000080' as UUIDv7,
    decision: 'approved',
    resolvedBy: 'user',
    resolvedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeAgentChangeLog(overrides: Partial<AgentChangeLog> = {}): AgentChangeLog {
  return {
    id: '01942e8f-8e3a-7000-8000-000000000082' as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    documentType: 'user_model',
    documentId: '01942e8f-8e3a-7000-8000-000000000013' as UUIDv7,
    initiatedBy: 'agent',
    previousSnapshot: { preferences: { language: 'en' } },
    newSnapshot: { preferences: { language: 'en', theme: 'dark' } },
    patch: { preferences: { theme: 'dark' } },
    previousVersion: 1,
    newVersion: 2,
    createdAt: DEFAULT_TS,
    ...overrides,
  };
}
