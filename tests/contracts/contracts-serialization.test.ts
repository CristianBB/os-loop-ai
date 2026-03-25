import { describe, it, expect } from 'vitest';
import type {
  IsoDateString,
  UUIDv7,
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  UserModel,
  PolicySet,
  AgentSettings,
  BootDefinition,
  BootstrapDefinition,
  ConversationSession,
  ConversationMessage,
  ConversationCheckpointSummary,
  ConversationCompactionResult,
  ConversationTitleSuggestion,
  AgentRun,
  AgentRunStep,
  PlannerContext,
  ToolManifest,
  ToolExecutionRequest,
  ToolExecutionResult,
  SkillPackage,
  SkillValidationResult,
  MemoryEntry,
  MemorySourceRef,
  MemorySearchQuery,
  MemoryCandidateExtraction,
  MarketplaceRepositorySkillRef,
  MarketplaceSearchResult,
  MarketplaceCompatibilityReport,
  MarketplaceTrustReport,
  MarketplaceInstallPlan,
  InstalledSkillRecord,
  SkillUpdateRecord,
  VoiceSession,
  VoiceTranscriptChunk,
  ScheduledTask,
  ScheduleDefinition,
  ScheduledRun,
  RetryPolicy,
  SyncOperation,
  DeviceRecord,
  StateSnapshot,
  EntityMergePolicy,
  SecretRecord,
  CredentialBinding,
  BindingValidationResult,
  ApprovalRequest,
  ApprovalDecisionRecord,
  RunReplayRecord,
  RuntimeEventLogRecord,
  StepInspectionRecord,
} from '@/types';

// --- Helpers ---

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
const id2 = '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7;

function roundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// --- Agent Documents ---

describe('Agent document serialization', () => {
  it('AgentProfile round-trips', () => {
    const profile: AgentProfile = {
      id,
      documentType: 'agent_profile',
      name: 'Loop',
      avatarUrl: 'https://example.com/avatar.png',
      bio: 'An agent',
      displayPreferences: { theme: 'dark' },
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    const result = roundTrip(profile);
    expect(result.name).toBe('Loop');
    expect(result.documentType).toBe('agent_profile');
    expect(result.displayPreferences).toEqual({ theme: 'dark' });
  });

  it('IdentityDefinition round-trips', () => {
    const def: IdentityDefinition = {
      id,
      documentType: 'identity_definition',
      traits: ['helpful', 'precise'],
      roleDefinition: 'Personal assistant',
      behavioralAnchors: ['stay focused'],
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    const result = roundTrip(def);
    expect(result.traits).toEqual(['helpful', 'precise']);
    expect(result.roleDefinition).toBe('Personal assistant');
  });

  it('SoulDefinition round-trips', () => {
    const soul: SoulDefinition = {
      id,
      documentType: 'soul_definition',
      principles: ['honesty'],
      values: ['clarity'],
      ethicalBoundaries: ['no harm'],
      toneGuidelines: ['professional'],
      personalityConstraints: ['not sarcastic'],
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    const result = roundTrip(soul);
    expect(result.principles).toEqual(['honesty']);
  });

  it('UserModel round-trips', () => {
    const model: UserModel = {
      id,
      documentType: 'user_model',
      preferences: { language: 'en' },
      context: { project: 'loop' },
      communicationPatterns: ['concise'],
      expertiseAreas: ['typescript'],
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(model).preferences).toEqual({ language: 'en' });
  });

  it('PolicySet round-trips', () => {
    const ps: PolicySet = {
      id,
      documentType: 'policy_set',
      memoryAcceptanceThresholds: { user: 0.7 },
      toolApprovalRequirements: { destructive: true },
      dataSensitivityClassifications: { pii: 'restricted' },
      autonomyLimits: { maxAutoActions: 5 },
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(ps).memoryAcceptanceThresholds).toEqual({ user: 0.7 });
  });

  it('AgentSettings round-trips', () => {
    const settings: AgentSettings = {
      id,
      documentType: 'agent_settings',
      defaultProvider: 'openai',
      model: 'gpt-4',
      temperature: 0.7,
      maxTokens: 4096,
      voiceSettings: null,
      compactionThresholds: { maxTurns: 40, maxTokenBudget: 8000, preserveRecentTurns: 10 },
      defaultModelPerProvider: { openai: 'gpt-4o', gemini: 'gemini-1.5-pro', claude: 'claude-sonnet-4-20250514' },
      preferredLanguage: 'en',
      memoryRetrievalLimits: { maxResults: 10, minRelevanceScore: 0.5 },
      uiPreferences: { theme: 'system', compactMode: false },
      syncPreferences: { enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300_000, deviceName: null },
      marketplacePreferences: { autoUpdateInstalled: true, allowPrerelease: false },
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(settings).compactionThresholds.maxTurns).toBe(40);
  });

  it('BootDefinition round-trips', () => {
    const boot: BootDefinition = {
      id,
      documentType: 'boot_definition',
      systemPromptPreamble: 'You are Loop.',
      mandatoryContextInjection: ['rules'],
      startupBehaviors: ['greet'],
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(boot).systemPromptPreamble).toBe('You are Loop.');
  });

  it('BootstrapDefinition round-trips', () => {
    const bootstrap: BootstrapDefinition = {
      id,
      documentType: 'bootstrap_definition',
      onboardingFlow: { step1: 'name' },
      initialDocumentPopulation: {},
      defaultSkillInstallation: ['search'],
      completed: false,
      completedAt: null,
      coreTemplateVersion: 1,
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(bootstrap).completed).toBe(false);
  });
});

// --- Conversations ---

describe('Conversation contract serialization', () => {
  it('ConversationSession round-trips', () => {
    const session: ConversationSession = {
      id,
      agentId: id2,
      title: 'Test chat',
      titleSource: 'manual',
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
      lastMessageAt: ts,
    };
    expect(roundTrip(session).title).toBe('Test chat');
    expect(roundTrip(session).agentId).toBe(id2);
  });

  it('ConversationMessage with content blocks round-trips', () => {
    const msg: ConversationMessage = {
      id,
      sessionId: id2,
      role: 'assistant',
      contentBlocks: [
        { type: 'text', text: 'Hello' },
        { type: 'tool_activity_reference', toolId: 'search', executionId: 'exec-1' },
        { type: 'system_note', note: 'Thinking...', severity: 'info' },
      ],
      status: 'completed',
      toolCalls: null,
      toolResults: null,
      createdAt: ts,
      updatedAt: ts,
      linkedRunId: null,
    };
    const result = roundTrip(msg);
    expect(result.contentBlocks).toHaveLength(3);
    expect(result.contentBlocks[0].type).toBe('text');
    expect(result.contentBlocks[1].type).toBe('tool_activity_reference');
  });

  it('ConversationMessage with skill_setup_reference block round-trips', () => {
    const msg: ConversationMessage = {
      id,
      sessionId: id2,
      role: 'assistant',
      contentBlocks: [
        { type: 'text', text: 'Skill created!' },
        {
          type: 'skill_setup_reference',
          skillId: 'skill-1',
          skillName: 'Gmail Manager',
          requiredBindings: [
            { name: 'Google Client ID', scope: 'google_client_id', description: 'OAuth client ID for Google', required: true },
            { name: 'Google Client Secret', scope: 'google_client_secret', description: 'OAuth client secret for Google', required: true },
          ],
        },
      ],
      status: 'completed',
      toolCalls: null,
      toolResults: null,
      createdAt: ts,
      updatedAt: ts,
      linkedRunId: null,
    };
    const result = roundTrip(msg);
    expect(result.contentBlocks).toHaveLength(2);
    const setupBlock = result.contentBlocks[1];
    expect(setupBlock.type).toBe('skill_setup_reference');
    if (setupBlock.type === 'skill_setup_reference') {
      expect(setupBlock.skillId).toBe('skill-1');
      expect(setupBlock.skillName).toBe('Gmail Manager');
      expect(setupBlock.requiredBindings).toHaveLength(2);
      expect(setupBlock.requiredBindings[0].scope).toBe('google_client_id');
    }
  });

  it('ConversationMessage with interrupted status round-trips', () => {
    const msg: ConversationMessage = {
      id,
      sessionId: id2,
      role: 'assistant',
      contentBlocks: [
        { type: 'text', text: 'Partial response...' },
        { type: 'system_note', note: 'This response was interrupted by a page reload.', severity: 'warning' },
      ],
      status: 'interrupted',
      toolCalls: null,
      toolResults: null,
      createdAt: ts,
      updatedAt: ts,
      linkedRunId: null,
    };
    const result = roundTrip(msg);
    expect(result.status).toBe('interrupted');
    expect(result.contentBlocks).toHaveLength(2);
    expect(result.contentBlocks[1].type).toBe('system_note');
  });

  it('ConversationCheckpointSummary round-trips', () => {
    const cp: ConversationCheckpointSummary = {
      id,
      sessionId: id2,
      turnRangeStart: 0,
      turnRangeEnd: 28,
      summary: 'Discussed testing approach.',
      goals: ['fix bug'],
      unresolvedItems: [],
      learnedPreferences: ['concise'],
      referencedTools: ['search'],
      referencedSkills: [],
      extractedMemoryCandidates: ['user prefers TS'],
      createdAt: ts,
    };
    expect(roundTrip(cp).goals).toEqual(['fix bug']);
  });

  it('ConversationCompactionResult round-trips', () => {
    const cr: ConversationCompactionResult = {
      jobId: id,
      sessionId: id2,
      status: 'completed',
      messagesProcessed: 30,
      checkpointId: id,
      error: null,
      completedAt: ts,
    };
    expect(roundTrip(cr).messagesProcessed).toBe(30);
  });

  it('ConversationTitleSuggestion round-trips', () => {
    const title: ConversationTitleSuggestion = {
      sessionId: id,
      title: 'Bug fix discussion',
      source: 'generated',
    };
    expect(roundTrip(title).source).toBe('generated');
  });
});

// --- Runtime ---

describe('Runtime contract serialization', () => {
  it('AgentRun round-trips', () => {
    const run: AgentRun = {
      id,
      sessionId: id2,
      trigger: 'user_message',
      status: 'running',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 0,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    expect(roundTrip(run).trigger).toBe('user_message');
  });

  it('PlannerContext round-trips', () => {
    const ctx: PlannerContext = {
      systemPreamble: 'You are Loop.',
      policies: 'Be helpful.',
      userModel: 'User is a developer.',
      currentDocuments: '',
      checkpointSummaries: [],
      retrievedMemories: [{ content: 'User likes TS', category: 'user', score: 0.9 }],
      recentRawTurns: [],
      activeObjective: 'Help with testing',
    };
    expect(roundTrip(ctx).systemPreamble).toBe('You are Loop.');
  });
});

// --- Tools ---

describe('Tool contract serialization', () => {
  it('ToolManifest round-trips', () => {
    const manifest: ToolManifest = {
      id,
      name: 'web-search',
      description: 'Search the web',
      version: '1.0.0',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      outputSchema: { type: 'object' },
      permissions: [{ type: 'network', scope: 'https://*', description: 'Web access' }],
      requiredBindings: [{ name: 'api_key', scope: 'search_api', description: 'API key', required: true }],
      networkRequirements: [{ urlPattern: 'https://api.search.com/*', methods: ['GET'], description: 'Search API' }],
    };
    expect(roundTrip(manifest).permissions[0].type).toBe('network');
  });

  it('ToolExecutionRequest round-trips', () => {
    const req: ToolExecutionRequest = { executionId: id, runId: id2, toolId: 'search', args: { query: 'test' } };
    expect(roundTrip(req).args).toEqual({ query: 'test' });
  });

  it('ToolExecutionResult round-trips', () => {
    const result: ToolExecutionResult = { executionId: id, toolId: 'search', status: 'completed', result: { data: 'found' }, error: null, duration: 120 };
    expect(roundTrip(result).duration).toBe(120);
  });
});

// --- Skills ---

describe('Skill contract serialization', () => {
  it('SkillPackage round-trips', () => {
    const pkg: SkillPackage = {
      id,
      name: 'summarizer',
      description: 'Summarize text',
      version: '1.0.0',
      sourceType: 'local',
      lifecycleState: 'installed',
      sourceRepositoryUrl: null,
      author: 'user',
      authorship: { origin: 'user' },
      manifest: {
        schemaVersion: '2.0',
        capabilities: ['summarize'],
        requiredBindings: [],
        permissions: [],
        inputSchema: {},
        outputSchema: {},
        compatibilityRequirements: [],
        oauth: [],
        llmUsage: [],
        wasm: [],
        views: [],
        tools: [],
        lifecycleHooks: [],
        sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
      },
      moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
      compiledModule: null,
      config: null,
      configSchema: null,
      runtimeDependencies: [],
      requiredTools: [],
      docs: null,
      trustMetadata: null,
      installedAt: ts,
      forkedFrom: null,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(pkg).moduleSource).toContain('execute');
  });

  it('SkillPackage draft round-trips', () => {
    const draft: SkillPackage = {
      id,
      name: 'new-skill',
      description: 'A draft skill',
      version: '0.1.0',
      sourceType: 'local',
      lifecycleState: 'draft',
      sourceRepositoryUrl: null,
      author: 'user',
      authorship: { origin: 'user' },
      moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
      manifest: { capabilities: ['test'] },
      compiledModule: null,
      config: null,
      configSchema: null,
      runtimeDependencies: [],
      requiredTools: [],
      docs: null,
      trustMetadata: null,
      installedAt: null,
      forkedFrom: null,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(draft).moduleSource).toContain('execute');
  });

  it('SkillValidationResult round-trips', () => {
    const result: SkillValidationResult = {
      skillId: id,
      valid: false,
      issues: [],
      errors: ['Missing input schema'],
      warnings: ['No permissions declared'],
    };
    expect(roundTrip(result).errors).toHaveLength(1);
  });
});

// --- Memory ---

describe('Memory contract serialization', () => {
  it('MemoryEntry embedding requires special serialization', () => {
    const embedding = new Float32Array([0.1, 0.2, 0.3]);
    const entry: MemoryEntry = {
      id,
      agentId: id2,
      title: null,
      category: 'episodic',
      content: 'User asked about testing',
      embedding,
      confidence: 0.9,
      importance: 0.8,
      sensitivity: 'normal',
      sourceSessionId: id2,
      sourceMessageId: null,
      sourceRefs: [],
      tags: ['testing'],
      accessCount: 0,
      lastAccessedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };

    // Naive JSON round-trip loses Float32Array data
    const naive = JSON.parse(JSON.stringify(entry));
    expect(naive.embedding).not.toBeInstanceOf(Float32Array);

    // Proper serialization with Array.from / new Float32Array
    const serialized = JSON.stringify({
      ...entry,
      embedding: Array.from(entry.embedding),
    });
    const deserialized = JSON.parse(serialized);
    const restored = new Float32Array(deserialized.embedding);
    expect(restored).toBeInstanceOf(Float32Array);
    expect(restored[0]).toBeCloseTo(0.1);
    expect(restored.length).toBe(3);
  });

  it('MemorySourceRef round-trips', () => {
    const ref: MemorySourceRef = {
      sessionId: id,
      messageId: id2,
      checkpointId: null,
      extractionMethod: 'conversation',
    };
    expect(roundTrip(ref).extractionMethod).toBe('conversation');
  });

  it('MemoryCandidateExtraction round-trips', () => {
    const candidate: MemoryCandidateExtraction = {
      sessionId: id,
      messageId: id2,
      category: 'semantic',
      content: 'Project uses Vitest',
      confidence: 0.95,
      importance: 0.7,
    };
    expect(roundTrip(candidate).category).toBe('semantic');
  });
});

// --- Marketplace ---

describe('Marketplace contract serialization', () => {
  it('MarketplaceSearchResult round-trips', () => {
    const result: MarketplaceSearchResult = {
      query: 'search tool',
      results: [{
        sourceRepositoryId: 'repo-official',
        sourceRepositoryLabel: 'Official',
        sourceRepositoryUrl: 'https://github.com/example/skills',
        skillSlug: 'web-search',
        folderPath: 'skills/web-search',
        version: '1.0.0',
        title: 'Web Search',
        shortDescription: 'Search the web',
        tags: ['search'],
        publisher: { name: 'dev' },
        trust: { isOfficial: true, securityStatus: 'audited', repositoryStars: 100, lastCommitAt: null },
        compatibility: { status: 'compatible', warnings: [] },
        manifestResolved: true,
        moduleSourceResolved: false,
      }],
      totalCount: 1,
      page: 1,
      pageSize: 20,
      sourcesSummary: [
        { sourceId: 'repo-official', sourceLabel: 'Official', status: 'success', resultCount: 1 },
      ],
    };
    expect(roundTrip(result).results[0].title).toBe('Web Search');
    expect(roundTrip(result).sourcesSummary[0].status).toBe('success');
  });

  it('MarketplaceInstallPlan round-trips', () => {
    const skillRef: MarketplaceRepositorySkillRef = {
      sourceRepositoryId: 'repo-official',
      sourceRepositoryLabel: 'Official',
      sourceRepositoryUrl: 'https://github.com/example/skills',
      skillSlug: 'web-search',
      folderPath: 'skills/web-search',
      version: '1.0.0',
      title: 'Search',
      shortDescription: 'Search the web',
      tags: ['search'],
      publisher: { name: 'dev' },
      trust: { isOfficial: true, securityStatus: 'audited', repositoryStars: 500, lastCommitAt: null },
      compatibility: { status: 'compatible', warnings: [] },
      manifestResolved: true,
      moduleSourceResolved: false,
    };

    const plan: MarketplaceInstallPlan = {
      sourceRepositoryId: 'repo-official',
      skillRef,
      compatibilityReport: { skillId: 'web-search', status: 'compatible', warnings: [], blockers: [] },
      trustReport: {
        skillId: 'web-search',
        verified: true,
        lastAuditedAt: ts,
        securityStatus: 'audited',
        repositoryStars: 500,
        lastCommitAt: null,
        isOfficial: true,
      },
      requiredBindings: ['api_key'],
      requiredPermissions: ['network:https://api.example.com/*'],
      requiresConfiguration: true,
      estimatedSize: 1024,
    };
    expect(roundTrip(plan).compatibilityReport.status).toBe('compatible');
  });
});

// --- Voice ---

describe('Voice contract serialization', () => {
  it('VoiceSession round-trips', () => {
    const session: VoiceSession = { id, conversationSessionId: id, status: 'idle', startedAt: ts, endedAt: null, error: null, config: {} };
    expect(roundTrip(session).status).toBe('idle');
  });

  it('VoiceTranscriptChunk round-trips', () => {
    const chunk: VoiceTranscriptChunk = { id, sessionId: id2, text: 'hello', isFinal: true, timestamp: ts };
    expect(roundTrip(chunk).isFinal).toBe(true);
  });
});

// --- Scheduler ---

describe('Scheduler contract serialization', () => {
  it('ScheduledTask round-trips', () => {
    const task: ScheduledTask = {
      id,
      name: 'daily-check',
      description: 'Run daily',
      schedule: { type: 'cron', intervalMs: null, cronExpression: '0 9 * * *', scheduledAt: null },
      enabled: true,
      lastRunId: null,
      nextRunAt: ts,
      missedRunPolicy: 'skip',
      retryPolicy: null,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(roundTrip(task).schedule.cronExpression).toBe('0 9 * * *');
  });

  it('RetryPolicy round-trips', () => {
    const policy: RetryPolicy = { maxRetries: 3, backoffType: 'exponential', baseDelayMs: 1000, maxDelayMs: 30000 };
    expect(roundTrip(policy).backoffType).toBe('exponential');
  });
});

// --- Sync ---

describe('Sync contract serialization', () => {
  it('SyncOperation round-trips', () => {
    const op: SyncOperation = { id, direction: 'pull', entityType: 'conversation', status: 'completed', recordsAffected: 10, startedAt: ts, completedAt: ts, error: null };
    expect(roundTrip(op).recordsAffected).toBe(10);
  });

  it('DeviceRecord round-trips', () => {
    const device: DeviceRecord = { id, deviceName: 'MacBook', lastSeenAt: ts, lastSyncedAt: ts, syncVersion: 42 };
    expect(roundTrip(device).syncVersion).toBe(42);
  });
});

// --- Vault ---

describe('Vault contract serialization', () => {
  it('SecretRecord encryptedValue requires special serialization', () => {
    const data = new Uint8Array([1, 2, 3, 4]).buffer;
    const iv = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
    const secret: SecretRecord = { id, name: 'API Key', encryptedValue: data, iv, createdAt: ts, updatedAt: ts };

    // Naive JSON loses ArrayBuffer and Uint8Array
    const naive = JSON.parse(JSON.stringify(secret));
    expect(naive.encryptedValue).not.toBeInstanceOf(ArrayBuffer);

    // Proper: base64 encode/decode
    const encoded = btoa(String.fromCharCode(...new Uint8Array(secret.encryptedValue)));
    const decoded = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)).buffer;
    expect(new Uint8Array(decoded)).toEqual(new Uint8Array(data));
  });

  it('CredentialBinding round-trips', () => {
    const binding: CredentialBinding = {
      id,
      secretId: id2,
      targetType: 'skill',
      targetId: 'search',
      scope: 'api_key',
      allowedDomains: ['https://api.search.com/*'],
      allowedTools: [],
      createdAt: ts,
      revokedAt: null,
    };
    expect(roundTrip(binding).allowedDomains).toEqual(['https://api.search.com/*']);
  });
});

// --- Approvals ---

describe('Approval contract serialization', () => {
  it('ApprovalRequest round-trips', () => {
    const req: ApprovalRequest = { id, runId: id2, sessionId: id, action: 'delete-file', reason: 'Cleaning up', options: ['approve', 'deny'], status: 'pending', gatedAction: null, requestedAt: ts };
    expect(roundTrip(req).options).toEqual(['approve', 'deny']);
  });

  it('ApprovalRequest with consumed status round-trips', () => {
    const req: ApprovalRequest = { id, runId: id2, sessionId: id, action: 'delete-file', reason: 'Cleaning up', options: ['approve', 'deny'], status: 'consumed', gatedAction: null, requestedAt: ts };
    expect(roundTrip(req).status).toBe('consumed');
  });

  it('ApprovalRequest with resume_failed status round-trips', () => {
    const req: ApprovalRequest = { id, runId: id2, sessionId: id, action: 'delete-file', reason: 'Cleaning up', options: ['approve', 'deny'], status: 'resume_failed', gatedAction: null, requestedAt: ts };
    expect(roundTrip(req).status).toBe('resume_failed');
  });

  it('ApprovalDecisionRecord round-trips', () => {
    const dec: ApprovalDecisionRecord = { id, requestId: id2, decision: 'approve', resolvedBy: 'user', resolvedAt: ts };
    expect(roundTrip(dec).resolvedBy).toBe('user');
  });
});

// --- Observability ---

describe('Observability contract serialization', () => {
  it('RuntimeEventLogRecord round-trips', () => {
    const record: RuntimeEventLogRecord = {
      id,
      eventId: id2,
      runId: id,
      type: 'tool.started',
      timestamp: ts,
      payload: { toolId: 'search', toolName: 'Search', args: {} },
      persistedAt: ts,
    };
    expect(roundTrip(record).type).toBe('tool.started');
  });
});
