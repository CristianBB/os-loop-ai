import { describe, it, expect } from 'vitest';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';
import type { SkillManifest } from '@/types/skill-manifest';

describe('normalizeManifest', () => {
  const baseManifestFields = {
    schemaVersion: '2.0' as const,
    capabilities: ['test'],
    requiredBindings: [],
    permissions: [],
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: { isolation: 'standard' as const, maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
  };

  it('fills all execution-model defaults for a partial manifest', () => {
    const result = normalizeManifest(baseManifestFields);

    expect(result.executionMode).toBe('declarative');
    expect(result.workspaceSupport).toBe('none');
    expect(result.workspaceSchemaVersion).toBeNull();
    expect(result.longRunningSupport).toBe('none');
    expect(result.userInputSupport).toBe(false);
    expect(result.artifactVersioningSupport).toBe(false);
    expect(result.supportedPlatforms).toEqual([]);
    expect(result.bridgeRequirement).toBe('never');
    expect(result.agenticConfig).toEqual({
      enabled: false,
      requiresWorkspace: false,
      supportsBackgroundExecution: false,
      supportsRoleBasedExecution: false,
      maxStepsPerRun: null,
      defaultStepBudget: null,
    });
  });

  it('preserves explicitly set executionMode', () => {
    const result = normalizeManifest({ ...baseManifestFields, executionMode: 'flow' });
    expect(result.executionMode).toBe('flow');
  });

  it('preserves agentic config when explicitly set', () => {
    const agenticConfig = {
      enabled: true,
      requiresWorkspace: true,
      supportsBackgroundExecution: true,
      supportsRoleBasedExecution: true,
      maxStepsPerRun: 100,
      defaultStepBudget: 50,
    };
    const result = normalizeManifest({
      ...baseManifestFields,
      executionMode: 'agentic',
      agenticConfig,
    });
    expect(result.agenticConfig).toEqual(agenticConfig);
  });

  it('passes through a fully explicit manifest unchanged', () => {
    const full: SkillManifest = {
      ...baseManifestFields,
      supportedPlatforms: ['macos'],
      bridgeRequirement: 'required',
      workspaceSupport: 'required',
      workspaceSchemaVersion: '1.0.0',
      longRunningSupport: 'required',
      userInputSupport: true,
      artifactVersioningSupport: true,
      executionMode: 'agentic',
      agenticConfig: {
        enabled: true,
        requiresWorkspace: true,
        supportsBackgroundExecution: true,
        supportsRoleBasedExecution: true,
        maxStepsPerRun: 100,
        defaultStepBudget: 50,
      },
    };
    const result = normalizeManifest(full);
    expect(result).toEqual(full);
  });

  it('fills default (disabled) agenticConfig when executionMode is agentic but agenticConfig is missing', () => {
    // This tests the normalizer's behavior — validation catches the semantic mismatch later
    const result = normalizeManifest({ ...baseManifestFields, executionMode: 'agentic' });
    expect(result.executionMode).toBe('agentic');
    expect(result.agenticConfig).toEqual({
      enabled: false,
      requiresWorkspace: false,
      supportsBackgroundExecution: false,
      supportsRoleBasedExecution: false,
      maxStepsPerRun: null,
      defaultStepBudget: null,
    });
  });

  it('does not share agenticConfig reference between calls', () => {
    const result1 = normalizeManifest(baseManifestFields);
    const result2 = normalizeManifest(baseManifestFields);
    expect(result1.agenticConfig).not.toBe(result2.agenticConfig);
  });
});
