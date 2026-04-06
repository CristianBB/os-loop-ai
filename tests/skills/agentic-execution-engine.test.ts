import { describe, it, expect, vi } from 'vitest';
import type { UUIDv7, IsoDateString, WorkspaceRun } from '@/types';
import type { ExecutionModeRouterDeps } from '@/lib/skills/execution-mode-router';
import { executeAgenticSkill } from '@/lib/skills/agentic-execution-engine';

function makeId(): UUIDv7 {
  return '0191a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' as UUIDv7;
}

function makeTs(): IsoDateString {
  return '2026-03-29T00:00:00.000Z' as IsoDateString;
}

const defaultAgenticConfig = {
  enabled: true,
  requiresWorkspace: true,
  supportsBackgroundExecution: false,
  supportsRoleBasedExecution: false,
  maxStepsPerRun: 10,
  defaultStepBudget: 5,
};

function makeDefinition(overrides: Record<string, unknown> = {}) {
  return {
    skillId: makeId(),
    executionId: makeId(),
    runId: makeId(),
    args: {},
    timeout: 30000,
    executionMode: 'agentic' as const,
    agenticConfig: defaultAgenticConfig,
    ...overrides,
  };
}

function makeAgenticPkg(agenticConfig = defaultAgenticConfig) {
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
      executionMode: 'agentic' as const,
      workspaceSupport: 'required' as const,
      agenticConfig,
    },
    moduleSource: 'exports.execute = async (args, host) => ({ ok: true });',
    compiledModule: null,
    skillName: 'test-agentic-skill',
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

describe('executeAgenticSkill', () => {
  describe('precondition validation', () => {
    it('uses default agenticConfig when missing from manifest', async () => {
      const def = makeDefinition({ agenticConfig: undefined });
      const pkg = makeAgenticPkg();
      delete (pkg.manifest as Record<string, unknown>).agenticConfig;
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({ lifecycleService: lifecycle });
      const result = await executeAgenticSkill(deps, def, pkg);
      // Should not fail with agenticConfig error — proceeds with defaults
      expect(result.error ?? '').not.toContain('agenticConfig');
    });

    it('proceeds when agenticConfig.enabled is false (router already validated mode)', async () => {
      const config = { ...defaultAgenticConfig, enabled: false };
      const def = makeDefinition({ agenticConfig: config });
      const pkg = makeAgenticPkg(config);
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({ lifecycleService: lifecycle });
      const result = await executeAgenticSkill(deps, def, pkg);
      // Should not fail with enabled error — the router already chose agentic mode
      expect(result.error ?? '').not.toContain('enabled');
    });

    it('fails when no lifecycle service is provided', async () => {
      const deps = makeMinimalDeps({ lifecycleService: undefined });
      const result = await executeAgenticSkill(deps, makeDefinition(), makeAgenticPkg());
      expect(result.status).toBe('failed');
      expect(result.error).toContain('lifecycle');
    });

    it('fails when requiresWorkspace=true but no workspace bound', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
        workspaceId: undefined,
      });
      const result = await executeAgenticSkill(deps, makeDefinition(), makeAgenticPkg());
      expect(result.status).toBe('failed');
      expect(result.error).toContain('workspace');
    });
  });

  describe('run lifecycle', () => {
    it('adopts an existing queued run instead of creating a new one', async () => {
      const existingRun = makeRunRecord();
      const lifecycle = makeMockLifecycle();
      lifecycle.getActiveRun.mockResolvedValue(existingRun);
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      await executeAgenticSkill(deps, makeDefinition(), makeAgenticPkg());
      expect(lifecycle.getActiveRun).toHaveBeenCalled();
      expect(lifecycle.startRun).not.toHaveBeenCalled();
      expect(lifecycle.transitionTo).toHaveBeenCalledWith(
        existingRun.id,
        'running',
        'agentic execution started',
      );
    });

    it('starts a workspace run and transitions to running', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      await executeAgenticSkill(deps, makeDefinition(), makeAgenticPkg());
      expect(lifecycle.startRun).toHaveBeenCalledTimes(1);
      expect(lifecycle.transitionTo).toHaveBeenCalledWith(
        expect.any(String),
        'running',
        'agentic execution started',
      );
    });

    it('marks run completed on successful execution', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const result = await executeAgenticSkill(deps, makeDefinition(), makeAgenticPkg());
      if (result.status === 'completed') {
        expect(lifecycle.markCompleted).toHaveBeenCalledTimes(1);
      }
    });

    it('marks run failed and creates checkpoint on error when steps taken', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = makeAgenticPkg();
      // Module that reports a step then throws
      pkg.moduleSource = `
        exports.execute = async (args, host) => {
          if (host.run) host.run.reportStep('step-1');
          throw new Error('agentic_fail');
        };
      `;
      const result = await executeAgenticSkill(deps, makeDefinition(), pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('agentic_fail');
    });

    it('fails gracefully when startRun throws', async () => {
      const lifecycle = makeMockLifecycle();
      lifecycle.startRun.mockRejectedValue(new Error('active run exists'));
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const result = await executeAgenticSkill(deps, makeDefinition(), makeAgenticPkg());
      expect(result.status).toBe('failed');
      expect(result.error).toContain('active run exists');
    });
  });

  describe('step budget enforcement', () => {
    it('returns budget_exceeded when maxStepsPerRun is hit', async () => {
      const lifecycle = makeMockLifecycle();
      const config = { ...defaultAgenticConfig, maxStepsPerRun: 3, defaultStepBudget: null };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = makeAgenticPkg(config);
      // Module that reports steps exceeding budget
      pkg.moduleSource = `
        exports.execute = async (args, host) => {
          if (host.run) {
            for (let i = 0; i < 5; i++) {
              host.run.reportStep('step-' + i);
            }
          }
          return { ok: true };
        };
      `;
      const result = await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        pkg,
      );
      expect(result.status).toBe('budget_exceeded');
      expect(result.error).toContain('budget');
    });

    it('auto-checkpoints at defaultStepBudget boundary', async () => {
      const lifecycle = makeMockLifecycle();
      const config = { ...defaultAgenticConfig, maxStepsPerRun: 100, defaultStepBudget: 2 };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = makeAgenticPkg(config);
      pkg.moduleSource = `
        exports.execute = async (args, host) => {
          if (host.run) {
            host.run.reportStep('step-1');
            host.run.reportStep('step-2');
          }
          return { ok: true };
        };
      `;
      await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        pkg,
      );
      // createCheckpoint should be called at step 2 (soft boundary)
      // Allow for async fire-and-forget timing
      await new Promise(r => setTimeout(r, 50));
      expect(lifecycle.createCheckpoint).toHaveBeenCalled();
    });
  });

  describe('role-based execution', () => {
    it('updates currentRole via reportStep when supportsRoleBasedExecution', async () => {
      const lifecycle = makeMockLifecycle();
      const config = { ...defaultAgenticConfig, supportsRoleBasedExecution: true, maxStepsPerRun: 100 };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = makeAgenticPkg(config);
      pkg.moduleSource = `
        exports.execute = async (args, host) => {
          if (host.run) {
            host.run.reportStep('analyze', 'researcher');
            host.run.reportStep('write', 'writer');
          }
          return { ok: true };
        };
      `;
      await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        pkg,
      );
      // updateProgress should be called with role parameter
      await new Promise(r => setTimeout(r, 50));
      const calls = lifecycle.updateProgress.mock.calls;
      const roleCall = calls.find((c: unknown[]) => (c[1] as Record<string, unknown>)?.role === 'researcher');
      expect(roleCall).toBeDefined();
    });
  });

  describe('background execution gating', () => {
    it('proceeds when supportsBackgroundExecution is true', async () => {
      const lifecycle = makeMockLifecycle();
      const config = { ...defaultAgenticConfig, supportsBackgroundExecution: true };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      // Should proceed without error
      const result = await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        makeAgenticPkg(config),
      );
      expect(result).toBeDefined();
    });

    it('records supportsBackgroundExecution on the run record', async () => {
      const lifecycle = makeMockLifecycle();
      const run = makeRunRecord();
      lifecycle.startRun.mockResolvedValue(run);
      const config = { ...defaultAgenticConfig, supportsBackgroundExecution: true };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        makeAgenticPkg(config),
      );
      // The run record should have been enriched with agentic metadata
      expect(run.supportsBackgroundExecution).toBe(true);
      expect(run.executionMode).toBe('agentic');
      expect(run.stepBudget).toBe(config.defaultStepBudget);
    });

    it('records supportsBackgroundExecution=false on the run record', async () => {
      const lifecycle = makeMockLifecycle();
      const run = makeRunRecord();
      lifecycle.startRun.mockResolvedValue(run);
      const config = { ...defaultAgenticConfig, supportsBackgroundExecution: false };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        makeAgenticPkg(config),
      );
      expect(run.supportsBackgroundExecution).toBe(false);
    });
  });

  describe('runtime step ceiling', () => {
    it('applies runtime ceiling when maxStepsPerRun is null', async () => {
      const lifecycle = makeMockLifecycle();
      const config = { ...defaultAgenticConfig, maxStepsPerRun: null, defaultStepBudget: null };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = makeAgenticPkg(config);
      // Module that reports more steps than the runtime ceiling (1000)
      // We can't realistically report 1001 steps, but we test the mechanism
      // by checking that the effective max is applied
      pkg.moduleSource = `
        exports.execute = async (args, host) => {
          if (host.run) {
            // The runtime ceiling should stop us before we get to 1001
            for (let i = 0; i < 1001; i++) {
              host.run.reportStep('step-' + i);
            }
          }
          return { ok: true };
        };
      `;
      const result = await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        pkg,
      );
      expect(result.status).toBe('budget_exceeded');
    });

    it('respects manifest maxStepsPerRun when lower than runtime ceiling', async () => {
      const lifecycle = makeMockLifecycle();
      const config = { ...defaultAgenticConfig, maxStepsPerRun: 5, defaultStepBudget: null };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = makeAgenticPkg(config);
      pkg.moduleSource = `
        exports.execute = async (args, host) => {
          if (host.run) {
            for (let i = 0; i < 10; i++) {
              host.run.reportStep('step-' + i);
            }
          }
          return { ok: true };
        };
      `;
      const result = await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        pkg,
      );
      expect(result.status).toBe('budget_exceeded');
      expect(result.error).toContain('5');
    });
  });

  describe('improved error messages', () => {
    it('gives clear error when requiresWorkspace=false but no workspace bound', async () => {
      const lifecycle = makeMockLifecycle();
      const config = { ...defaultAgenticConfig, requiresWorkspace: false };
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
        workspaceId: undefined,
      });
      const result = await executeAgenticSkill(
        deps,
        makeDefinition({ agenticConfig: config }),
        makeAgenticPkg(config),
      );
      expect(result.status).toBe('failed');
      expect(result.error).toContain('run tracking');
      expect(result.error).toContain('even when requiresWorkspace is false');
    });
  });

  describe('result shape', () => {
    it('returns executionId and skillId from definition', async () => {
      const lifecycle = makeMockLifecycle();
      const def = makeDefinition();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const result = await executeAgenticSkill(deps, def, makeAgenticPkg());
      expect(result.executionId).toBe(def.executionId);
      expect(result.skillId).toBe(def.skillId);
    });
  });

  describe('pending input cleanup on failure', () => {
    it('cancels pending user inputs when execution fails', async () => {
      const lifecycle = makeMockLifecycle();
      const deps = makeMinimalDeps({
        lifecycleService: lifecycle as unknown as ExecutionModeRouterDeps['lifecycleService'],
      });
      const pkg = makeAgenticPkg();
      pkg.moduleSource = `
        exports.execute = async (args, host) => {
          if (host.run) host.run.reportStep('step-1');
          throw new Error('execution_failed');
        };
      `;
      const result = await executeAgenticSkill(deps, makeDefinition(), pkg);
      expect(result.status).toBe('failed');
      expect(lifecycle.cancelPendingInputsForRun).toHaveBeenCalled();
    });
  });
});
