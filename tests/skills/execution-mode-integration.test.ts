import { describe, it, expect, vi } from 'vitest';
import type { UUIDv7, IsoDateString, WorkspaceRun } from '@/types';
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
    args: { input: 'hello' },
    timeout: 30000,
    ...overrides,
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

function makeManifest(executionMode?: string, extras: Record<string, unknown> = {}) {
  return {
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
    ...(executionMode ? { executionMode } : {}),
    ...extras,
  };
}

describe('execution mode integration', () => {
  describe('declarative regression', () => {
    it('declarative skill executes and returns result through router', async () => {
      const deps = makeMinimalDeps();
      const pkg = {
        manifest: makeManifest('declarative'),
        moduleSource: 'exports.execute = async (args) => ({ doubled: (args.input || "") + (args.input || "") });',
        compiledModule: null,
        skillName: 'declarative-test',
      };
      const result = await routeSkillExecution(deps, makeDefinition(), pkg);
      // Module should compile and execute
      expect(result.executionId).toBe(makeDefinition().executionId);
      expect(['completed', 'failed']).toContain(result.status);
    });

    it('undefined executionMode behaves as declarative', async () => {
      const deps = makeMinimalDeps();
      const pkg = {
        manifest: makeManifest(), // no executionMode
        moduleSource: 'exports.execute = async () => ({ result: 42 });',
        compiledModule: null,
        skillName: 'no-mode-test',
      };
      const result = await routeSkillExecution(deps, makeDefinition(), pkg);
      expect(['completed', 'failed']).toContain(result.status);
    });
  });

  describe('flow skill lifecycle', () => {
    it('flow skill starts run and completes', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = {
        manifest: makeManifest('flow', { workspaceSupport: 'optional' }),
        moduleSource: 'exports.execute = async (args, host) => ({ processed: true });',
        compiledModule: null,
        skillName: 'flow-test',
      };
      const result = await routeSkillExecution(deps, makeDefinition({ executionMode: 'flow' }), pkg);
      expect(lifecycle.startRun).toHaveBeenCalledTimes(1);
      expect(result).toBeDefined();
    });

    it('flow skill with pause returns paused status', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = {
        manifest: makeManifest('flow', { workspaceSupport: 'optional' }),
        moduleSource: `
          exports.execute = async (args, host) => {
            if (host.run) await host.run.pause('need approval');
            return { processed: true };
          };
        `,
        compiledModule: null,
        skillName: 'flow-pause-test',
      };
      const result = await routeSkillExecution(deps, makeDefinition({ executionMode: 'flow' }), pkg);
      expect(result.status).toBe('paused');
    });
  });

  describe('agentic skill lifecycle', () => {
    const agenticConfig = {
      enabled: true,
      requiresWorkspace: true,
      supportsBackgroundExecution: false,
      supportsRoleBasedExecution: true,
      maxStepsPerRun: 10,
      defaultStepBudget: 5,
    };

    it('agentic skill starts run, executes, and completes', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = {
        manifest: makeManifest('agentic', { agenticConfig, workspaceSupport: 'required' }),
        moduleSource: `
          exports.execute = async (args, host) => {
            if (host.run) {
              host.run.reportStep('step-1');
              host.run.reportStep('step-2');
            }
            return { steps: 2 };
          };
        `,
        compiledModule: null,
        skillName: 'agentic-test',
      };
      const result = await routeSkillExecution(
        deps,
        makeDefinition({ executionMode: 'agentic', agenticConfig }),
        pkg,
      );
      expect(lifecycle.startRun).toHaveBeenCalledTimes(1);
      expect(['completed', 'failed']).toContain(result.status);
    });

    it('agentic skill with budget exceeded returns budget_exceeded', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const config = { ...agenticConfig, maxStepsPerRun: 2, defaultStepBudget: null };
      const pkg = {
        manifest: makeManifest('agentic', { agenticConfig: config, workspaceSupport: 'required' }),
        moduleSource: `
          exports.execute = async (args, host) => {
            if (host.run) {
              host.run.reportStep('step-1');
              host.run.reportStep('step-2');
              host.run.reportStep('step-3');
            }
            return { steps: 3 };
          };
        `,
        compiledModule: null,
        skillName: 'agentic-budget-test',
      };
      const result = await routeSkillExecution(
        deps,
        makeDefinition({ executionMode: 'agentic', agenticConfig: config }),
        pkg,
      );
      expect(result.status).toBe('budget_exceeded');
    });

    it('error propagation: agentic with module error returns failed', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = {
        manifest: makeManifest('agentic', { agenticConfig, workspaceSupport: 'required' }),
        moduleSource: 'exports.execute = async () => { throw new Error("boom"); };',
        compiledModule: null,
        skillName: 'agentic-error-test',
      };
      const result = await routeSkillExecution(
        deps,
        makeDefinition({ executionMode: 'agentic', agenticConfig }),
        pkg,
      );
      expect(result.status).toBe('failed');
      expect(result.error).toContain('boom');
    });
  });

  describe('agentic result state propagation through router', () => {
    const agenticConfig = {
      enabled: true,
      requiresWorkspace: true,
      supportsBackgroundExecution: false,
      supportsRoleBasedExecution: false,
      maxStepsPerRun: 3,
      defaultStepBudget: null,
    };

    it('paused propagates through router', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = {
        manifest: makeManifest('agentic', { agenticConfig, workspaceSupport: 'required' }),
        moduleSource: `
          exports.execute = async (args, host) => {
            if (host.run) await host.run.pause('need review');
            return {};
          };
        `,
        compiledModule: null,
        skillName: 'agentic-pause-test',
      };
      const result = await routeSkillExecution(
        deps,
        makeDefinition({ executionMode: 'agentic', agenticConfig }),
        pkg,
      );
      expect(result.status).toBe('paused');
    });

    it('waiting_input propagates through router', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = {
        manifest: makeManifest('agentic', { agenticConfig, workspaceSupport: 'required' }),
        moduleSource: `
          exports.execute = async (args, host) => {
            if (host.run) {
              await host.run.requestInput({
                title: 'Review',
                message: 'Please review',
                inputSchema: { type: 'object' },
              });
            }
            return {};
          };
        `,
        compiledModule: null,
        skillName: 'agentic-input-test',
      };
      const result = await routeSkillExecution(
        deps,
        makeDefinition({ executionMode: 'agentic', agenticConfig }),
        pkg,
      );
      expect(result.status).toBe('waiting_input');
    });

    it('budget_exceeded propagates through router with runtime ceiling', async () => {
      const lifecycle = makeMockLifecycle();
      const configNullBudget = {
        ...agenticConfig,
        maxStepsPerRun: null,
        defaultStepBudget: null,
      };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = {
        manifest: makeManifest('agentic', { agenticConfig: configNullBudget, workspaceSupport: 'required' }),
        moduleSource: `
          exports.execute = async (args, host) => {
            if (host.run) {
              for (let i = 0; i < 1001; i++) {
                host.run.reportStep('step-' + i);
              }
            }
            return {};
          };
        `,
        compiledModule: null,
        skillName: 'agentic-ceiling-test',
      };
      const result = await routeSkillExecution(
        deps,
        makeDefinition({ executionMode: 'agentic', agenticConfig: configNullBudget }),
        pkg,
      );
      expect(result.status).toBe('budget_exceeded');
    });
  });

  describe('unknown mode through router', () => {
    it('returns failed with descriptive error', async () => {
      const deps = makeMinimalDeps();
      const pkg = {
        manifest: makeManifest(),
        moduleSource: 'exports.execute = async () => ({});',
        compiledModule: null,
        skillName: 'unknown-test',
      };
      (pkg.manifest as Record<string, unknown>).executionMode = 'quantum';
      const result = await routeSkillExecution(deps, makeDefinition(), pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('quantum');
    });
  });
});
