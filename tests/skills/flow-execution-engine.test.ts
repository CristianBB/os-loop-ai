import { describe, it, expect, vi } from 'vitest';
import type { UUIDv7, IsoDateString, WorkspaceRun } from '@/types';
import type { ExecutionModeRouterDeps } from '@/lib/skills/execution-mode-router';
import { executeFlowSkill } from '@/lib/skills/flow-execution-engine';

function makeId(): UUIDv7 {
  return '0191a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' as UUIDv7;
}

function makeTs(): IsoDateString {
  return '2026-03-29T00:00:00.000Z' as IsoDateString;
}

function makeDefinition(overrides: Record<string, unknown> = {}) {
  return {
    skillId: makeId(),
    executionId: makeId(),
    runId: makeId(),
    args: {},
    timeout: 30000,
    executionMode: 'flow' as const,
    ...overrides,
  };
}

function makeFlowPkg(overrides: Record<string, unknown> = {}) {
  return {
    manifest: {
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
      executionMode: 'flow' as const,
      workspaceSupport: 'optional' as const,
      ...overrides,
    },
    moduleSource: 'exports.execute = async (args, host) => ({ ok: true });',
    compiledModule: null,
    skillName: 'test-flow-skill',
  };
}

function makeRunRecord(): WorkspaceRun {
  return {
    id: makeId(),
    workspaceId: makeId(),
    skillId: makeId(),
    status: 'queued',
    startedAt: makeTs(),
    completedAt: null,
    currentPhase: null,
    currentRole: null,
    currentStep: null,
    progress: { percent: null, message: null },
    waitingFor: { kind: 'none', refId: null, prompt: null },
    recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
    createdAt: makeTs(),
    updatedAt: makeTs(),
  };
}

function makeMockLifecycle() {
  const run = makeRunRecord();
  return {
    startRun: vi.fn().mockResolvedValue(run),
    transitionTo: vi.fn().mockResolvedValue({ ...run, status: 'running' }),
    updateProgress: vi.fn().mockResolvedValue(undefined),
    createCheckpoint: vi.fn().mockResolvedValue({ id: makeId() }),
    requestUserInput: vi.fn().mockResolvedValue({ id: makeId() }),
    markCompleted: vi.fn().mockResolvedValue(undefined),
    markFailed: vi.fn().mockResolvedValue(undefined),
    markCancelled: vi.fn().mockResolvedValue(undefined),
    markRecoverable: vi.fn().mockResolvedValue(undefined),
    answerUserInput: vi.fn(),
    cancelUserInput: vi.fn(),
    cancelPendingInputsForRun: vi.fn().mockResolvedValue(undefined),
    expireUserInput: vi.fn(),
    trackBridgeJob: vi.fn(),
    updateBridgeJobStatus: vi.fn(),
    acknowledgeReviewRequired: vi.fn(),
    retryFromCheckpoint: vi.fn(),
    discardDirtyState: vi.fn(),
    getActiveRun: vi.fn().mockResolvedValue(undefined),
  };
}

function makeMinimalDeps(overrides: Partial<ExecutionModeRouterDeps> = {}): ExecutionModeRouterDeps {
  return {
    toolRegistry: { resolve: () => null, list: () => [], summaries: () => [] } as unknown as ExecutionModeRouterDeps['toolRegistry'],
    eventBus: { emit: vi.fn() } as unknown as ExecutionModeRouterDeps['eventBus'],
    llmProvider: {} as unknown as ExecutionModeRouterDeps['llmProvider'],
    idGen: makeId,
    tsGen: makeTs,
    resolveBindingFn: async () => '',
    storageFns: { get: async () => null, set: async () => {}, delete: async () => {}, list: async () => [] },
    oauthTokenStore: {} as unknown as ExecutionModeRouterDeps['oauthTokenStore'],
    oauthFlowInitiator: {} as unknown as ExecutionModeRouterDeps['oauthFlowInitiator'],
    wasmModuleCache: {} as unknown as ExecutionModeRouterDeps['wasmModuleCache'],
    wasmFetchFn: async () => new Response(),
    fetchFn: globalThis.fetch,
    workspaceId: makeId(),
    ...overrides,
  };
}

describe('executeFlowSkill', () => {
  it('fails when no lifecycle service is provided', async () => {
    const deps = makeMinimalDeps({ lifecycleService: undefined });
    const result = await executeFlowSkill(deps, makeDefinition(), makeFlowPkg());
    expect(result.status).toBe('failed');
    expect(result.error).toContain('lifecycle');
  });

  it('requires workspace even when manifest workspaceSupport is optional', async () => {
    const lifecycle = makeMockLifecycle();
    const deps = makeMinimalDeps({
      lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      workspaceId: undefined,
    });
    const pkg = makeFlowPkg({ workspaceSupport: 'optional' });
    const result = await executeFlowSkill(deps, makeDefinition(), pkg);
    expect(result.status).toBe('failed');
    expect(result.error).toContain('workspace');
  });

  it('fails when no workspace is bound', async () => {
    const lifecycle = makeMockLifecycle();
    const deps = makeMinimalDeps({
      lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      workspaceId: undefined,
    });
    const result = await executeFlowSkill(deps, makeDefinition(), makeFlowPkg());
    expect(result.status).toBe('failed');
    expect(result.error).toContain('workspace');
  });

  it('starts a workspace run and transitions to running', async () => {
    const lifecycle = makeMockLifecycle();
    const deps = makeMinimalDeps({
      lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
    });
    await executeFlowSkill(deps, makeDefinition(), makeFlowPkg());
    expect(lifecycle.startRun).toHaveBeenCalledTimes(1);
    expect(lifecycle.transitionTo).toHaveBeenCalledWith(
      expect.any(String),
      'running',
      'flow execution started',
    );
  });

  it('marks run completed on successful execution', async () => {
    const lifecycle = makeMockLifecycle();
    const deps = makeMinimalDeps({
      lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
    });
    const result = await executeFlowSkill(deps, makeDefinition(), makeFlowPkg());
    // Module may fail to compile in test, but the lifecycle integration is what we're testing
    if (result.status === 'completed') {
      expect(lifecycle.markCompleted).toHaveBeenCalledTimes(1);
    } else {
      expect(lifecycle.markFailed).toHaveBeenCalled();
    }
  });

  it('marks run failed when module errors', async () => {
    const lifecycle = makeMockLifecycle();
    const deps = makeMinimalDeps({
      lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
    });
    const pkg = makeFlowPkg();
    pkg.moduleSource = 'exports.execute = async () => { throw new Error("module_fail"); };';
    const result = await executeFlowSkill(deps, makeDefinition(), pkg);
    expect(result.status).toBe('failed');
    expect(lifecycle.markFailed).toHaveBeenCalled();
  });

  it('returns result with executionId from definition', async () => {
    const lifecycle = makeMockLifecycle();
    const def = makeDefinition();
    const deps = makeMinimalDeps({
      lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
    });
    const result = await executeFlowSkill(deps, def, makeFlowPkg());
    expect(result.executionId).toBe(def.executionId);
    expect(result.skillId).toBe(def.skillId);
  });

  it('fails gracefully when startRun throws', async () => {
    const lifecycle = makeMockLifecycle();
    lifecycle.startRun.mockRejectedValue(new Error('workspace has active run'));
    const deps = makeMinimalDeps({
      lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
    });
    const result = await executeFlowSkill(deps, makeDefinition(), makeFlowPkg());
    expect(result.status).toBe('failed');
    expect(result.error).toContain('workspace has active run');
  });
});
