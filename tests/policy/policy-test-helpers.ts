import type { IsoDateString, UUIDv7, PolicySet, AgentSettings, RuntimeEvent } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type {
  UnifiedPolicyConfig,
  PolicyEvaluationContext,
} from '@/lib/policy/types';

const DEFAULT_TS = '2025-01-15T10:30:00.000Z' as IsoDateString;

export function makeUnifiedPolicyConfig(
  overrides: Partial<UnifiedPolicyConfig> = {},
): UnifiedPolicyConfig {
  return {
    policySet: makePolicySet(),
    agentSettings: makeAgentSettings(),
    skillOverrides: {},
    ...overrides,
  };
}

export function makePolicyEvaluationContext(
  overrides: Partial<PolicyEvaluationContext> = {},
): PolicyEvaluationContext {
  return {
    userInitiated: false,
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
    syncPreferences: { enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300_000, deviceName: null },
    marketplacePreferences: { autoUpdateInstalled: true, allowPrerelease: false },
    wakeLockPreference: 'ask_every_time',
    version: 1,
    createdAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
    ...overrides,
  };
}

export function makeStubEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
  const emitted: RuntimeEvent[] = [];
  return {
    emitted,
    subscribe() {
      return () => {};
    },
    subscribeAll() {
      return () => {};
    },
    emit(event: RuntimeEvent) {
      emitted.push(event);
    },
  };
}

export function makeSequentialIdGen(): () => UUIDv7 {
  let counter = 0;
  return () => `01942e8f-8e3a-7000-8000-${String(++counter).padStart(12, '0')}` as UUIDv7;
}

export function makeTimestampGen(): () => IsoDateString {
  return () => DEFAULT_TS;
}
