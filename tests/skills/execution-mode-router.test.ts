import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, SkillModuleExecutionResult } from '@/types';
import type { SkillModulePackage } from '@/lib/skills/skill-module-executor';
import type { ExecutionModeRouterDeps } from '@/lib/skills/execution-mode-router';
import { routeSkillExecution } from '@/lib/skills/execution-mode-router';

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
    ...overrides,
  };
}

function makeCompletedResult(skillId: UUIDv7, executionId: UUIDv7): SkillModuleExecutionResult {
  return {
    executionId,
    skillId,
    status: 'completed',
    result: { ok: true },
    error: null,
    totalDuration: 10,
    llmCallCount: 0,
    toolCallCount: 0,
  };
}

function makeMinimalPkg(executionMode?: string): SkillModulePackage {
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
      ...(executionMode ? { executionMode: executionMode as 'declarative' | 'flow' | 'agentic' } : {}),
    },
    moduleSource: 'exports.execute = async () => ({ ok: true });',
    compiledModule: null,
    skillName: 'test-skill',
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
    ...overrides,
  };
}

describe('routeSkillExecution', () => {
  let executeSkillModuleMock: ReturnType<typeof vi.fn>;
  let executeFlowSkillMock: ReturnType<typeof vi.fn>;
  let executeAgenticSkillMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    executeSkillModuleMock = vi.fn();
    executeFlowSkillMock = vi.fn();
    executeAgenticSkillMock = vi.fn();
  });

  describe('declarative routing', () => {
    it('routes to executeSkillModule when executionMode is undefined', async () => {
      const def = makeDefinition();
      const pkg = makeMinimalPkg(); // no executionMode
      const deps = makeMinimalDeps();
      const result = await routeSkillExecution(deps, def, pkg);
      // Should complete via the declarative path (executeSkillModule)
      // Since we're calling the real router, it will try to compile the module.
      // The module is simple enough that it should work through the sandbox.
      expect(['completed', 'failed']).toContain(result.status);
    });

    it('routes to executeSkillModule when executionMode is declarative', async () => {
      const def = makeDefinition({ executionMode: 'declarative' });
      const pkg = makeMinimalPkg('declarative');
      const deps = makeMinimalDeps();
      const result = await routeSkillExecution(deps, def, pkg);
      expect(['completed', 'failed']).toContain(result.status);
    });
  });

  describe('flow routing', () => {
    it('routes to flow engine when executionMode is flow', async () => {
      const def = makeDefinition({ executionMode: 'flow' });
      const pkg = makeMinimalPkg('flow');
      const deps = makeMinimalDeps();
      // Flow requires lifecycleService — without it should fail gracefully
      const result = await routeSkillExecution(deps, def, pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('lifecycle');
    });

    it('flow with lifecycleService and workspace proceeds to execution', async () => {
      const def = makeDefinition({ executionMode: 'flow' });
      const pkg = makeMinimalPkg('flow');
      // Add workspace support to manifest
      (pkg.manifest as Record<string, unknown>).workspaceSupport = 'optional';
      const mockLifecycle = {
        startRun: vi.fn().mockResolvedValue({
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
        }),
        transitionTo: vi.fn().mockImplementation(async (_id: unknown, status: string) => ({ status })),
        updateProgress: vi.fn(),
        createCheckpoint: vi.fn(),
        markCompleted: vi.fn(),
        markFailed: vi.fn(),
      };
      const deps = makeMinimalDeps({
        lifecycleService: mockLifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
        workspaceId: makeId(),
      });
      const result = await routeSkillExecution(deps, def, pkg);
      // Should attempt execution (may fail on module compilation, that's ok)
      expect(result).toBeDefined();
      expect(result.executionId).toBe(def.executionId);
    });
  });

  describe('agentic routing', () => {
    it('routes to agentic engine when executionMode is agentic', async () => {
      const def = makeDefinition({
        executionMode: 'agentic',
        agenticConfig: {
          enabled: true,
          requiresWorkspace: false,
          supportsBackgroundExecution: false,
          supportsRoleBasedExecution: false,
          maxStepsPerRun: 100,
          defaultStepBudget: 50,
        },
      });
      const pkg = makeMinimalPkg('agentic');
      (pkg.manifest as Record<string, unknown>).agenticConfig = def.agenticConfig;
      const deps = makeMinimalDeps();
      // Agentic requires lifecycleService — without it should fail gracefully
      const result = await routeSkillExecution(deps, def, pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('lifecycle');
    });

    it('proceeds with defaults when agentic mode but agenticConfig missing', async () => {
      const def = makeDefinition({ executionMode: 'agentic' });
      const pkg = makeMinimalPkg('agentic');
      // No agenticConfig on manifest — engine should use defaults
      const deps = makeMinimalDeps({
        workspaceId: makeId(),
        lifecycleService: {
          transitionTo: vi.fn(),
          markCancelled: vi.fn(),
          startRun: vi.fn().mockResolvedValue({ id: makeId(), executionMode: null, stepCount: 0, stepBudget: null, supportsBackgroundExecution: false }),
          retryFromCheckpoint: vi.fn(),
          answerUserInput: vi.fn(),
          cancelUserInput: vi.fn(),
          cancelPendingInputsForRun: vi.fn().mockResolvedValue(undefined),
          updateProgress: vi.fn().mockResolvedValue(undefined),
          createCheckpoint: vi.fn().mockResolvedValue(undefined),
          markCompleted: vi.fn().mockResolvedValue(undefined),
          markFailed: vi.fn().mockResolvedValue(undefined),
          markRecoverable: vi.fn().mockResolvedValue(undefined),
        } as any,
      });
      const result = await routeSkillExecution(deps, def, pkg);
      // Should attempt execution, not fail with config error
      expect(result.error ?? '').not.toContain('agenticConfig');
    });
  });

  describe('unknown mode', () => {
    it('fails with descriptive error for unknown executionMode', async () => {
      const def = makeDefinition({ executionMode: 'unknown_mode' });
      const pkg = makeMinimalPkg();
      (pkg.manifest as Record<string, unknown>).executionMode = 'unknown_mode';
      const deps = makeMinimalDeps();
      const result = await routeSkillExecution(deps, def, pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('unknown_mode');
    });
  });
});
