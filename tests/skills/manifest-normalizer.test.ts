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

  it('infers enabled agenticConfig when executionMode is agentic but agenticConfig is missing', () => {
    const result = normalizeManifest({ ...baseManifestFields, executionMode: 'agentic' });
    expect(result.executionMode).toBe('agentic');
    expect(result.agenticConfig).toEqual({
      enabled: true,
      requiresWorkspace: true,
      supportsBackgroundExecution: false,
      supportsRoleBasedExecution: false,
      maxStepsPerRun: null,
      defaultStepBudget: null,
    });
  });

  it('preserves explicit agenticConfig.enabled=false even when executionMode is agentic', () => {
    const result = normalizeManifest({
      ...baseManifestFields,
      executionMode: 'agentic',
      agenticConfig: { enabled: false, requiresWorkspace: false, supportsBackgroundExecution: false, supportsRoleBasedExecution: false, maxStepsPerRun: null, defaultStepBudget: null },
    });
    expect(result.agenticConfig.enabled).toBe(false);
  });

  it('does not share agenticConfig reference between calls', () => {
    const result1 = normalizeManifest(baseManifestFields);
    const result2 = normalizeManifest(baseManifestFields);
    expect(result1.agenticConfig).not.toBe(result2.agenticConfig);
  });

  it('does not share sandbox reference between calls', () => {
    const result1 = normalizeManifest({});
    const result2 = normalizeManifest({});
    expect(result1.sandbox).not.toBe(result2.sandbox);
  });

  it('fills all fields from a completely empty partial', () => {
    const result = normalizeManifest({});

    expect(result.schemaVersion).toBe('2.0');
    expect(result.capabilities).toEqual([]);
    expect(result.requiredBindings).toEqual([]);
    expect(result.permissions).toEqual([]);
    expect(result.inputSchema).toEqual({ type: 'object', properties: {}, required: [] });
    expect(result.outputSchema).toEqual({ type: 'object', properties: {}, required: [] });
    expect(result.compatibilityRequirements).toEqual([]);
    expect(result.oauth).toEqual([]);
    expect(result.llmUsage).toEqual([]);
    expect(result.wasm).toEqual([]);
    expect(result.views).toEqual([]);
    expect(result.tools).toEqual([]);
    expect(result.lifecycleHooks).toEqual([]);
    expect(result.sandbox).toEqual({
      isolation: 'standard',
      maxExecutionMs: 30000,
      maxMemoryMB: 64,
      allowedGlobals: [],
      networkRules: [],
    });
    expect(result.supportedPlatforms).toEqual([]);
    expect(result.bridgeRequirement).toBe('never');
    expect(result.workspaceSupport).toBe('none');
    expect(result.workspaceSchemaVersion).toBeNull();
    expect(result.longRunningSupport).toBe('none');
    expect(result.userInputSupport).toBe(false);
    expect(result.artifactVersioningSupport).toBe(false);
    expect(result.executionMode).toBe('declarative');
    expect(result.agenticConfig).toEqual({
      enabled: false,
      requiresWorkspace: false,
      supportsBackgroundExecution: false,
      supportsRoleBasedExecution: false,
      maxStepsPerRun: null,
      defaultStepBudget: null,
    });
    expect(result.requiredMcpServers).toBeUndefined();
    expect(result.requiredMcpTools).toBeUndefined();
  });

  it('preserves existing array and object fields when provided', () => {
    const custom = {
      capabilities: ['custom-cap'],
      oauth: [{ providerId: 'test', displayName: 'Test', grantType: 'authorization_code' as const, authorizationUrl: 'https://a', tokenUrl: 'https://t', scopes: ['s'], pkceRequired: false, clientIdBinding: 'CID', redirectPath: '/cb' }],
      sandbox: { isolation: 'strict' as const, maxExecutionMs: 5000, maxMemoryMB: 16, allowedGlobals: ['Math'], networkRules: [] },
    };
    const result = normalizeManifest(custom);
    expect(result.capabilities).toEqual(['custom-cap']);
    expect(result.oauth).toHaveLength(1);
    expect(result.oauth[0].providerId).toBe('test');
    expect(result.sandbox.isolation).toBe('strict');
    expect(result.sandbox.maxExecutionMs).toBe(5000);
    expect(result.sandbox.allowedGlobals).toEqual(['Math']);
  });
});
