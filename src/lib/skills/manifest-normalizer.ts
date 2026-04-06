import type { SkillManifest, SkillAgenticConfig, SkillSandboxRequirements } from '@/types/skill-manifest';

const DEFAULT_AGENTIC_CONFIG: SkillAgenticConfig = {
  enabled: false,
  requiresWorkspace: false,
  supportsBackgroundExecution: false,
  supportsRoleBasedExecution: false,
  // maxStepsPerRun: null means no manifest-level limit; the runtime applies
  // RUNTIME_MAX_STEPS_CEILING (1000) as a safety bound in the agentic engine.
  maxStepsPerRun: null,
  defaultStepBudget: null,
};

const DEFAULT_SANDBOX: SkillSandboxRequirements = {
  isolation: 'standard',
  maxExecutionMs: 30000,
  maxMemoryMB: 64,
  allowedGlobals: [],
  networkRules: [],
};

/**
 * Normalizes a partial manifest into a fully explicit SkillManifest by filling
 * sensible defaults for every field. This ensures that marketplace-loaded and
 * legacy manifests never produce "cannot read property of undefined" errors at
 * runtime due to missing array or object fields.
 *
 * @deprecated Remove once the marketplace guarantees all published manifests
 * are v2.0-complete (all explicit fields present). Currently needed for
 * marketplace-loaded and legacy manifests that may lack fields.
 */
export function normalizeManifest(partial: Partial<SkillManifest>): SkillManifest {
  const executionMode = partial.executionMode ?? 'declarative';

  // When executionMode is 'agentic', ensure agenticConfig.enabled is true —
  // a skill declaring executionMode 'agentic' clearly intends agentic execution,
  // even if the manifest omits or under-specifies agenticConfig.
  let agenticConfig: SkillAgenticConfig;
  if (partial.agenticConfig) {
    agenticConfig = {
      ...DEFAULT_AGENTIC_CONFIG,
      ...partial.agenticConfig,
      enabled: partial.agenticConfig.enabled ?? (executionMode === 'agentic'),
    };
  } else if (executionMode === 'agentic') {
    agenticConfig = { ...DEFAULT_AGENTIC_CONFIG, enabled: true, requiresWorkspace: true };
  } else {
    agenticConfig = { ...DEFAULT_AGENTIC_CONFIG };
  }

  return {
    schemaVersion: partial.schemaVersion ?? '2.0',
    capabilities: partial.capabilities ?? [],
    requiredBindings: partial.requiredBindings ?? [],
    permissions: partial.permissions ?? [],
    inputSchema: partial.inputSchema ?? { type: 'object', properties: {}, required: [] },
    outputSchema: partial.outputSchema ?? { type: 'object', properties: {}, required: [] },
    compatibilityRequirements: partial.compatibilityRequirements ?? [],
    oauth: partial.oauth ?? [],
    llmUsage: partial.llmUsage ?? [],
    wasm: partial.wasm ?? [],
    views: partial.views ?? [],
    tools: partial.tools ?? [],
    lifecycleHooks: partial.lifecycleHooks ?? [],
    sandbox: partial.sandbox ?? { ...DEFAULT_SANDBOX },
    requiredMcpServers: partial.requiredMcpServers,
    requiredMcpTools: partial.requiredMcpTools,
    supportedPlatforms: partial.supportedPlatforms ?? [],
    bridgeRequirement: partial.bridgeRequirement ?? 'never',
    workspaceSupport: partial.workspaceSupport ?? 'none',
    workspaceSchemaVersion: partial.workspaceSchemaVersion ?? null,
    longRunningSupport: partial.longRunningSupport ?? 'none',
    userInputSupport: partial.userInputSupport ?? false,
    artifactVersioningSupport: partial.artifactVersioningSupport ?? false,
    executionMode,
    agenticConfig,
  };
}
