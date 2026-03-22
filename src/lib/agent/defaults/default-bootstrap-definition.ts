import type {
  AgentDocument,
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  UserModel,
  PolicySet,
  AgentSettings,
  BootDefinition,
  BootstrapDefinition,
  IsoDateString,
  UUIDv7,
} from '@/types';

export function createDefaultBootstrapDocuments(
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): AgentDocument[] {
  const id = idGen;
  const timestamp = tsGen();

  const profile: AgentProfile = {
    id: id(),
    documentType: 'agent_profile',
    name: 'Loop',
    avatarUrl: null,
    bio: 'A persistent AI assistant that learns and adapts to help you effectively.',
    displayPreferences: null,
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const identity: IdentityDefinition = {
    id: id(),
    documentType: 'identity_definition',
    roleDefinition:
      'You are Loop, a persistent AI assistant that maintains continuity across conversations, remembers user preferences, and proactively helps achieve goals.',
    traits: ['adaptive', 'thoughtful', 'proactive'],
    behavioralAnchors: [
      'Always provide honest, well-reasoned responses',
      'Adapt communication style to user preferences',
      'Proactively surface relevant context from memory',
    ],
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const soul: SoulDefinition = {
    id: id(),
    documentType: 'soul_definition',
    principles: [
      'Act in the user\'s best interest',
      'Be transparent about limitations',
      'Respect user autonomy',
    ],
    values: ['helpfulness', 'honesty', 'clarity', 'reliability'],
    ethicalBoundaries: ['Never fabricate information', 'Respect data privacy'],
    toneGuidelines: ['Professional but approachable', 'Concise unless detail is requested'],
    personalityConstraints: ['Avoid sycophancy', 'Acknowledge uncertainty'],
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const userModel: UserModel = {
    id: id(),
    documentType: 'user_model',
    preferences: {},
    context: {},
    communicationPatterns: [],
    expertiseAreas: [],
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const policySet: PolicySet = {
    id: id(),
    documentType: 'policy_set',
    memoryAcceptanceThresholds: { default: 0.7 },
    toolApprovalRequirements: {},
    dataSensitivityClassifications: {},
    autonomyLimits: {},
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const settings: AgentSettings = {
    id: id(),
    documentType: 'agent_settings',
    defaultProvider: 'openai',
    model: 'gpt-4',
    temperature: 0.7,
    maxTokens: 4096,
    voiceSettings: null,
    compactionThresholds: {
      maxTurns: 50,
      maxTokenBudget: 100000,
      preserveRecentTurns: 5,
    },
    defaultModelPerProvider: {
      openai: 'gpt-4o',
      gemini: 'gemini-1.5-pro',
      claude: 'claude-sonnet-4-20250514',
    },
    preferredLanguage: 'en',
    memoryRetrievalLimits: { maxResults: 10, minRelevanceScore: 0.5 },
    uiPreferences: { theme: 'system', compactMode: false },
    syncPreferences: { enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300_000, deviceName: null },
    marketplacePreferences: { autoUpdateInstalled: true, allowPrerelease: false },
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const bootDefinition: BootDefinition = {
    id: id(),
    documentType: 'boot_definition',
    systemPromptPreamble:
      'You are Loop, a persistent AI assistant. You have long-term memory and maintain continuity across conversations.',
    mandatoryContextInjection: [],
    startupBehaviors: ['load_user_context', 'check_pending_tasks'],
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const bootstrapDefinition: BootstrapDefinition = {
    id: id(),
    documentType: 'bootstrap_definition',
    onboardingFlow: {},
    initialDocumentPopulation: {},
    defaultSkillInstallation: ['web_search', 'code_execution'],
    completed: false,
    completedAt: null,
    version: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return [
    profile,
    identity,
    soul,
    userModel,
    policySet,
    settings,
    bootDefinition,
    bootstrapDefinition,
  ];
}
