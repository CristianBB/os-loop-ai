import { describe, it, expect } from 'vitest';
import {
  mergeAgentProfile,
  mergeIdentityDefinition,
  mergeSoulDefinition,
  mergePolicySet,
  mergeAgentSettings,
  mergeBootDefinition,
  mergeBootstrapDefinition,
} from '@/lib/agent/services/core-merge-rules';
import type {
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  PolicySet,
  AgentSettings,
  BootDefinition,
  BootstrapDefinition,
  IsoDateString,
  UUIDv7,
} from '@/types';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;

function makeProfile(overrides: Partial<AgentProfile> = {}): AgentProfile {
  return {
    id,
    documentType: 'agent_profile',
    name: 'Loop',
    avatarUrl: null,
    bio: 'A persistent AI assistant that learns and adapts to help you effectively.',
    displayPreferences: null,
    version: 1,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeIdentity(overrides: Partial<IdentityDefinition> = {}): IdentityDefinition {
  return {
    id,
    documentType: 'identity_definition',
    roleDefinition: 'You are Loop, a persistent AI assistant that maintains continuity across conversations, remembers user preferences, and proactively helps achieve goals.',
    traits: ['adaptive', 'thoughtful', 'proactive'],
    behavioralAnchors: [
      'Always provide honest, well-reasoned responses',
      'Adapt communication style to user preferences',
      'Proactively surface relevant context from memory',
    ],
    version: 1,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeSoul(overrides: Partial<SoulDefinition> = {}): SoulDefinition {
  return {
    id,
    documentType: 'soul_definition',
    principles: ["Act in the user's best interest", 'Be transparent about limitations', 'Respect user autonomy'],
    values: ['helpfulness', 'honesty', 'clarity', 'reliability'],
    ethicalBoundaries: ['Never fabricate information', 'Respect data privacy'],
    toneGuidelines: ['Professional but approachable', 'Concise unless detail is requested'],
    personalityConstraints: ['Avoid sycophancy', 'Acknowledge uncertainty'],
    version: 1,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makePolicySet(overrides: Partial<PolicySet> = {}): PolicySet {
  return {
    id,
    documentType: 'policy_set',
    memoryAcceptanceThresholds: { default: 0.7 },
    toolApprovalRequirements: {},
    dataSensitivityClassifications: {},
    autonomyLimits: {},
    version: 1,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeSettings(overrides: Partial<AgentSettings> = {}): AgentSettings {
  return {
    id,
    documentType: 'agent_settings',
    defaultProvider: 'openai',
    model: 'gpt-4o',
    temperature: 0.7,
    maxTokens: 4096,
    voiceSettings: null,
    compactionThresholds: { maxTurns: 50, maxTokenBudget: 100000, preserveRecentTurns: 5 },
    defaultModelPerProvider: { openai: 'gpt-4o', gemini: 'gemini-1.5-pro', claude: 'claude-sonnet-4-20250514' },
    preferredLanguage: 'en',
    memoryRetrievalLimits: { maxResults: 10, minRelevanceScore: 0.5 },
    uiPreferences: { theme: 'system', compactMode: false },
    syncPreferences: { enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300_000, deviceName: null },
    marketplacePreferences: { autoUpdateInstalled: true, allowPrerelease: false },
    version: 1,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeBootDef(overrides: Partial<BootDefinition> = {}): BootDefinition {
  return {
    id,
    documentType: 'boot_definition',
    systemPromptPreamble: '',
    mandatoryContextInjection: [],
    startupBehaviors: ['load_user_context', 'check_pending_tasks'],
    version: 1,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeBootstrapDef(overrides: Partial<BootstrapDefinition> = {}): BootstrapDefinition {
  return {
    id,
    documentType: 'bootstrap_definition',
    onboardingFlow: {},
    initialDocumentPopulation: {},
    defaultSkillInstallation: ['web_search', 'code_execution'],
    completed: true,
    completedAt: ts,
    coreTemplateVersion: 1,
    version: 1,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

// ---- AgentProfile ----

describe('mergeAgentProfile', () => {
  it('returns null when stored matches defaults', () => {
    const stored = makeProfile();
    const defaults = makeProfile();
    expect(mergeAgentProfile(stored, defaults)).toBeNull();
  });

  it('returns patch with name and bio when version === 1 and values differ', () => {
    const stored = makeProfile({ name: 'OldName', bio: 'Old bio' });
    const defaults = makeProfile({ name: 'Loop', bio: 'New bio' });
    const patch = mergeAgentProfile(stored, defaults);
    expect(patch).toEqual({ name: 'Loop', bio: 'New bio' });
  });

  it('returns null when version > 1 (user-managed)', () => {
    const stored = makeProfile({ version: 2, name: 'MyAgent' });
    const defaults = makeProfile({ name: 'Loop' });
    expect(mergeAgentProfile(stored, defaults)).toBeNull();
  });
});

// ---- IdentityDefinition ----

describe('mergeIdentityDefinition', () => {
  it('returns null when stored matches defaults', () => {
    const stored = makeIdentity();
    const defaults = makeIdentity();
    expect(mergeIdentityDefinition(stored, defaults)).toBeNull();
  });

  it('always returns roleDefinition patch when it differs', () => {
    const stored = makeIdentity({ version: 3, roleDefinition: 'Old role' });
    const defaults = makeIdentity();
    const patch = mergeIdentityDefinition(stored, defaults);
    expect(patch).toEqual({ roleDefinition: defaults.roleDefinition });
  });

  it('includes traits and behavioralAnchors when version === 1 and they differ', () => {
    const stored = makeIdentity({ traits: ['old'], behavioralAnchors: ['old anchor'] });
    const defaults = makeIdentity();
    const patch = mergeIdentityDefinition(stored, defaults);
    // roleDefinition unchanged → not in patch; traits and anchors differ → patched
    expect(patch).toEqual({
      traits: defaults.traits,
      behavioralAnchors: defaults.behavioralAnchors,
    });
  });

  it('skips traits and behavioralAnchors when version > 1', () => {
    const stored = makeIdentity({
      version: 2,
      roleDefinition: 'Old role',
      traits: ['custom'],
      behavioralAnchors: ['custom anchor'],
    });
    const defaults = makeIdentity();
    const patch = mergeIdentityDefinition(stored, defaults);
    expect(patch).toEqual({ roleDefinition: defaults.roleDefinition });
    expect(patch).not.toHaveProperty('traits');
    expect(patch).not.toHaveProperty('behavioralAnchors');
  });
});

// ---- SoulDefinition ----

describe('mergeSoulDefinition', () => {
  it('returns null when stored matches defaults', () => {
    const stored = makeSoul();
    const defaults = makeSoul();
    expect(mergeSoulDefinition(stored, defaults)).toBeNull();
  });

  it('always patches principles, values, ethicalBoundaries when they differ', () => {
    const stored = makeSoul({ version: 5, principles: ['old'] });
    const defaults = makeSoul();
    const patch = mergeSoulDefinition(stored, defaults);
    // Only principles differ; values/ethicalBoundaries match defaults → not in patch
    expect(patch).toEqual({ principles: defaults.principles });
  });

  it('includes toneGuidelines and personalityConstraints when version === 1', () => {
    const stored = makeSoul({ toneGuidelines: ['old tone'], personalityConstraints: ['old'] });
    const defaults = makeSoul();
    const patch = mergeSoulDefinition(stored, defaults);
    // Only toneGuidelines and personalityConstraints differ from defaults
    expect(patch).toEqual({
      toneGuidelines: defaults.toneGuidelines,
      personalityConstraints: defaults.personalityConstraints,
    });
  });

  it('skips toneGuidelines and personalityConstraints when version > 1', () => {
    const stored = makeSoul({
      version: 2,
      principles: ['old'],
      toneGuidelines: ['friendly', 'casual'],
      personalityConstraints: ['custom'],
    });
    const defaults = makeSoul();
    const patch = mergeSoulDefinition(stored, defaults);
    expect(patch).not.toHaveProperty('toneGuidelines');
    expect(patch).not.toHaveProperty('personalityConstraints');
  });
});

// ---- PolicySet ----

describe('mergePolicySet', () => {
  it('returns null when stored matches defaults', () => {
    const stored = makePolicySet();
    const defaults = makePolicySet();
    expect(mergePolicySet(stored, defaults)).toBeNull();
  });

  it('patches only memoryAcceptanceThresholds.default', () => {
    const stored = makePolicySet({
      memoryAcceptanceThresholds: { default: 0.5, custom: 0.8 },
    });
    const defaults = makePolicySet({ memoryAcceptanceThresholds: { default: 0.7 } });
    const patch = mergePolicySet(stored, defaults);
    expect(patch).toEqual({
      memoryAcceptanceThresholds: { default: 0.7, custom: 0.8 },
    });
  });

  it('preserves user-added threshold keys', () => {
    const stored = makePolicySet({
      memoryAcceptanceThresholds: { default: 0.7, myKey: 0.9 },
    });
    const defaults = makePolicySet();
    const patch = mergePolicySet(stored, defaults);
    expect(patch).toBeNull();
  });
});

// ---- AgentSettings ----

describe('mergeAgentSettings', () => {
  it('returns null when stored matches defaults', () => {
    const stored = makeSettings();
    const defaults = makeSettings();
    expect(mergeAgentSettings(stored, defaults)).toBeNull();
  });

  it('patches compactionThresholds when they differ', () => {
    const stored = makeSettings({
      compactionThresholds: { maxTurns: 30, maxTokenBudget: 80000, preserveRecentTurns: 3 },
    });
    const defaults = makeSettings();
    const patch = mergeAgentSettings(stored, defaults);
    expect(patch).toHaveProperty('compactionThresholds', defaults.compactionThresholds);
  });

  it('merges defaultModelPerProvider additively', () => {
    const stored = makeSettings({
      defaultModelPerProvider: { openai: 'gpt-4o', gemini: 'gemini-1.5-pro', claude: 'claude-sonnet-4-20250514', custom: 'my-model' },
    });
    const defaults = makeSettings({
      defaultModelPerProvider: { openai: 'gpt-4o-new', gemini: 'gemini-2.0', claude: 'claude-sonnet-4-20250514' },
    });
    const patch = mergeAgentSettings(stored, defaults);
    expect(patch).toHaveProperty('defaultModelPerProvider', {
      openai: 'gpt-4o-new',
      gemini: 'gemini-2.0',
      claude: 'claude-sonnet-4-20250514',
      custom: 'my-model',
    });
  });

  it('does not touch user-managed fields', () => {
    const stored = makeSettings({
      temperature: 0.9,
      preferredLanguage: 'es',
      compactionThresholds: { maxTurns: 30, maxTokenBudget: 80000, preserveRecentTurns: 3 },
    });
    const defaults = makeSettings();
    const patch = mergeAgentSettings(stored, defaults);
    // compactionThresholds differs → patched, but user-managed fields must NOT appear
    expect(patch).toHaveProperty('compactionThresholds');
    expect(patch).not.toHaveProperty('temperature');
    expect(patch).not.toHaveProperty('preferredLanguage');
    expect(patch).not.toHaveProperty('model');
    expect(patch).not.toHaveProperty('defaultProvider');
  });
});

// ---- BootDefinition ----

describe('mergeBootDefinition', () => {
  it('returns null when stored matches defaults', () => {
    const stored = makeBootDef();
    const defaults = makeBootDef();
    expect(mergeBootDefinition(stored, defaults)).toBeNull();
  });

  it('returns all changed fields from defaults', () => {
    const stored = makeBootDef({ startupBehaviors: ['old'], systemPromptPreamble: 'old preamble' });
    const defaults = makeBootDef();
    const patch = mergeBootDefinition(stored, defaults);
    // systemPromptPreamble and startupBehaviors differ; mandatoryContextInjection matches → not in patch
    expect(patch).toEqual({
      systemPromptPreamble: defaults.systemPromptPreamble,
      startupBehaviors: defaults.startupBehaviors,
    });
  });
});

// ---- BootstrapDefinition ----

describe('mergeBootstrapDefinition', () => {
  it('returns null when stored matches defaults', () => {
    const stored = makeBootstrapDef();
    const defaults = makeBootstrapDef();
    expect(mergeBootstrapDefinition(stored, defaults)).toBeNull();
  });

  it('patches defaultSkillInstallation when it differs', () => {
    const stored = makeBootstrapDef({ defaultSkillInstallation: ['web_search'] });
    const defaults = makeBootstrapDef({ defaultSkillInstallation: ['web_search', 'code_execution'] });
    const patch = mergeBootstrapDefinition(stored, defaults);
    expect(patch).toEqual({ defaultSkillInstallation: ['web_search', 'code_execution'] });
  });

  it('does not touch completed or completedAt', () => {
    const stored = makeBootstrapDef({
      completed: true,
      completedAt: ts,
      defaultSkillInstallation: ['old'],
    });
    const defaults = makeBootstrapDef({ defaultSkillInstallation: ['new'] });
    const patch = mergeBootstrapDefinition(stored, defaults);
    expect(patch).not.toHaveProperty('completed');
    expect(patch).not.toHaveProperty('completedAt');
    expect(patch).not.toHaveProperty('onboardingFlow');
  });
});
