import type {
  AgentProfile,
  IdentityDefinition,
  SoulDefinition,
  PolicySet,
  AgentSettings,
  BootDefinition,
  BootstrapDefinition,
} from '@/types';

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function collectChanges(patch: Record<string, unknown>): Record<string, unknown> | null {
  return Object.keys(patch).length > 0 ? patch : null;
}

export function mergeAgentProfile(
  stored: AgentProfile,
  defaults: AgentProfile,
): Partial<AgentProfile> | null {
  if (stored.version > 1) return null;

  const patch: Record<string, unknown> = {};
  if (stored.name !== defaults.name) patch.name = defaults.name;
  if (stored.bio !== defaults.bio) patch.bio = defaults.bio;
  return collectChanges(patch) as Partial<AgentProfile> | null;
}

export function mergeIdentityDefinition(
  stored: IdentityDefinition,
  defaults: IdentityDefinition,
): Partial<IdentityDefinition> | null {
  const patch: Record<string, unknown> = {};

  if (stored.roleDefinition !== defaults.roleDefinition) {
    patch.roleDefinition = defaults.roleDefinition;
  }

  if (stored.version === 1) {
    if (!deepEqual(stored.traits, defaults.traits)) patch.traits = defaults.traits;
    if (!deepEqual(stored.behavioralAnchors, defaults.behavioralAnchors)) {
      patch.behavioralAnchors = defaults.behavioralAnchors;
    }
  }

  return collectChanges(patch) as Partial<IdentityDefinition> | null;
}

export function mergeSoulDefinition(
  stored: SoulDefinition,
  defaults: SoulDefinition,
): Partial<SoulDefinition> | null {
  const patch: Record<string, unknown> = {};

  if (!deepEqual(stored.principles, defaults.principles)) patch.principles = defaults.principles;
  if (!deepEqual(stored.values, defaults.values)) patch.values = defaults.values;
  if (!deepEqual(stored.ethicalBoundaries, defaults.ethicalBoundaries)) {
    patch.ethicalBoundaries = defaults.ethicalBoundaries;
  }

  if (stored.version === 1) {
    if (!deepEqual(stored.toneGuidelines, defaults.toneGuidelines)) {
      patch.toneGuidelines = defaults.toneGuidelines;
    }
    if (!deepEqual(stored.personalityConstraints, defaults.personalityConstraints)) {
      patch.personalityConstraints = defaults.personalityConstraints;
    }
  }

  return collectChanges(patch) as Partial<SoulDefinition> | null;
}

export function mergePolicySet(
  stored: PolicySet,
  defaults: PolicySet,
): Partial<PolicySet> | null {
  const defaultThreshold = defaults.memoryAcceptanceThresholds.default;
  if (stored.memoryAcceptanceThresholds.default === defaultThreshold) return null;

  return {
    memoryAcceptanceThresholds: {
      ...stored.memoryAcceptanceThresholds,
      default: defaultThreshold,
    },
  };
}

export function mergeAgentSettings(
  stored: AgentSettings,
  defaults: AgentSettings,
): Partial<AgentSettings> | null {
  const patch: Record<string, unknown> = {};

  if (!deepEqual(stored.compactionThresholds, defaults.compactionThresholds)) {
    patch.compactionThresholds = defaults.compactionThresholds;
  }

  const mergedModels = { ...stored.defaultModelPerProvider, ...defaults.defaultModelPerProvider };
  if (!deepEqual(stored.defaultModelPerProvider, mergedModels)) {
    patch.defaultModelPerProvider = mergedModels;
  }

  return collectChanges(patch) as Partial<AgentSettings> | null;
}

export function mergeBootDefinition(
  stored: BootDefinition,
  defaults: BootDefinition,
): Partial<BootDefinition> | null {
  const patch: Record<string, unknown> = {};

  if (stored.systemPromptPreamble !== defaults.systemPromptPreamble) {
    patch.systemPromptPreamble = defaults.systemPromptPreamble;
  }
  if (!deepEqual(stored.mandatoryContextInjection, defaults.mandatoryContextInjection)) {
    patch.mandatoryContextInjection = defaults.mandatoryContextInjection;
  }
  if (!deepEqual(stored.startupBehaviors, defaults.startupBehaviors)) {
    patch.startupBehaviors = defaults.startupBehaviors;
  }

  return collectChanges(patch) as Partial<BootDefinition> | null;
}

export function mergeBootstrapDefinition(
  stored: BootstrapDefinition,
  defaults: BootstrapDefinition,
): Partial<BootstrapDefinition> | null {
  const patch: Record<string, unknown> = {};

  if (!deepEqual(stored.defaultSkillInstallation, defaults.defaultSkillInstallation)) {
    patch.defaultSkillInstallation = defaults.defaultSkillInstallation;
  }

  return collectChanges(patch) as Partial<BootstrapDefinition> | null;
}
