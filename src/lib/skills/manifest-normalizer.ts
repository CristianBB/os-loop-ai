import type { SkillManifest, SkillAgenticConfig } from '@/types/skill-manifest';

const DEFAULT_AGENTIC_CONFIG: SkillAgenticConfig = {
  enabled: false,
  requiresWorkspace: false,
  supportsBackgroundExecution: false,
  supportsRoleBasedExecution: false,
  maxStepsPerRun: null,
  defaultStepBudget: null,
};

/**
 * Normalizes a partial manifest into a fully explicit SkillManifest by filling
 * sensible defaults for any missing execution-model fields.
 *
 * @deprecated TODO: Remove once all skills declare explicit manifests.
 * This is a temporary backward-compatibility shim for the migration period.
 */
export function normalizeManifest(partial: Partial<SkillManifest>): SkillManifest {
  return {
    ...partial,
    supportedPlatforms: partial.supportedPlatforms ?? [],
    bridgeRequirement: partial.bridgeRequirement ?? 'never',
    workspaceSupport: partial.workspaceSupport ?? 'none',
    workspaceSchemaVersion: partial.workspaceSchemaVersion ?? null,
    longRunningSupport: partial.longRunningSupport ?? 'none',
    userInputSupport: partial.userInputSupport ?? false,
    artifactVersioningSupport: partial.artifactVersioningSupport ?? false,
    executionMode: partial.executionMode ?? 'declarative',
    agenticConfig: partial.agenticConfig ?? { ...DEFAULT_AGENTIC_CONFIG },
  } as SkillManifest;
}
