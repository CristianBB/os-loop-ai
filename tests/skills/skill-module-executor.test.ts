import { describe, it, expect, beforeEach, vi } from 'vitest';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import type { SkillModuleExecutorDeps, SkillModulePackage } from '@/lib/skills/skill-module-executor';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, SkillExecutionDefinition, RuntimeEvent, LlmProvider } from '@/types';
import { makeSkillId, resetSkillIdCounter, makeSkillManifest } from './skill-test-helpers';
import { makeStubToolHandler, makeToolManifest, resetToolIdCounter } from '../tools/tools-test-helpers';

function makeStubLlmProvider(): LlmProvider {
  return {
    generateResponse: vi.fn().mockResolvedValue({
      textContent: 'llm response',
      toolCalls: [],
    }),
  } as unknown as LlmProvider;
}

function makeDeps(overrides: Partial<SkillModuleExecutorDeps> = {}): SkillModuleExecutorDeps {
  return {
    toolRegistry: createToolRegistry(),
    eventBus: createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString }),
    llmProvider: makeStubLlmProvider(),
    idGen: () => makeSkillId(),
    tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    resolveBindingFn: vi.fn().mockRejectedValue(new Error('No binding')),
    storageFns: {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
    },
    oauthTokenStore: {
      getToken: vi.fn().mockResolvedValue(null),
      storeToken: vi.fn().mockResolvedValue(undefined),
    },
    oauthFlowInitiator: {
      startFlow: vi.fn().mockRejectedValue(new Error('No OAuth flow')),
    },
    wasmModuleCache: {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
    },
    wasmFetchFn: vi.fn().mockRejectedValue(new Error('No WASM fetch')),
    fetchFn: vi.fn().mockRejectedValue(new Error('No fetch')),
    ...overrides,
  };
}

function makeDefinition(overrides: Partial<SkillExecutionDefinition> = {}): SkillExecutionDefinition {
  return {
    skillId: makeSkillId(),
    executionId: makeSkillId(),
    runId: makeSkillId(),
    args: {},
    timeout: 5000,
    ...overrides,
  };
}

function makePackage(overrides: Partial<SkillModulePackage> = {}): SkillModulePackage {
  return {
    manifest: makeSkillManifest(),
    moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
    compiledModule: null,
    skillName: 'test-skill',
    ...overrides,
  };
}

describe('SkillModuleExecutor', () => {
  beforeEach(() => {
    resetSkillIdCounter();
    resetToolIdCounter();
  });

  describe('basic execution', () => {
    it('compiles and executes a TypeScript module', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        moduleSource: 'export async function execute(args: Record<string, unknown>, host: any): Promise<unknown> { return "hello from module"; }',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toBe('hello from module');
    });

    it('uses pre-compiled module when available', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        compiledModule: 'exports.execute = async function(args, host) { return "pre-compiled"; };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toBe('pre-compiled');
    });

    it('passes args to the module execute function', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        compiledModule: 'exports.execute = async function(args, host) { return args.greeting; };',
      });
      const def = makeDefinition({ args: { greeting: 'hello world' } });
      const result = await executeSkillModule(deps, def, pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toBe('hello world');
    });

    it('returns failed when module compilation fails', async () => {
      const deps = makeDeps();
      const pkg = makePackage({ moduleSource: '', compiledModule: null });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('compilation failed');
    });

    it('returns failed when module does not export execute', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        compiledModule: 'exports.helper = function() { return 1; };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('execute');
    });
  });

  describe('event emission', () => {
    it('emits sandbox.started, skill.started, and skill.completed events', async () => {
      const events: RuntimeEvent[] = [];
      const eventBus = createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString });
      eventBus.subscribeAll((e) => events.push(e));
      const deps = makeDeps({ eventBus });
      const pkg = makePackage({
        compiledModule: 'exports.execute = async function(args, host) { return "ok"; };',
      });
      await executeSkillModule(deps, makeDefinition(), pkg);
      const types = events.map((e) => e.type);
      expect(types).toContain('skill.sandbox.started');
      expect(types).toContain('skill.started');
      expect(types).toContain('skill.completed');
    });

    it('emits skill.failed event on error', async () => {
      const events: RuntimeEvent[] = [];
      const eventBus = createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString });
      eventBus.subscribeAll((e) => events.push(e));
      const deps = makeDeps({ eventBus });
      const pkg = makePackage({
        compiledModule: 'exports.execute = async function(args, host) { throw new Error("boom"); };',
      });
      await executeSkillModule(deps, makeDefinition(), pkg);
      expect(events.some((e) => e.type === 'skill.failed')).toBe(true);
    });
  });

  describe('host capabilities integration', () => {
    it('provides host.log to the module', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        compiledModule: `exports.execute = async function(args, host) {
          host.log.info("test message");
          return "logged";
        };`,
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toBe('logged');
    });

    it('provides host.storage to the module', async () => {
      const storageFns = {
        get: vi.fn().mockResolvedValue('stored-value'),
        set: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn().mockResolvedValue(undefined),
        list: vi.fn().mockResolvedValue([]),
      };
      const deps = makeDeps({ storageFns });
      const pkg = makePackage({
        compiledModule: `exports.execute = async function(args, host) {
          const val = await host.storage.get("mykey");
          return val;
        };`,
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      // Storage is skill-scoped, so it prefixes the key
      expect(storageFns.get).toHaveBeenCalled();
    });

    it('provides host.events to the module', async () => {
      const events: RuntimeEvent[] = [];
      const eventBus = createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString });
      eventBus.subscribeAll((e) => events.push(e));
      const deps = makeDeps({ eventBus });
      const pkg = makePackage({
        compiledModule: `exports.execute = async function(args, host) {
          host.events.emitProgress(0.5, "halfway there");
          return "done";
        };`,
      });
      await executeSkillModule(deps, makeDefinition(), pkg);
      expect(events.some((e) => e.type === 'skill.progress')).toBe(true);
    });

    it('tracks LLM calls through host.llm', async () => {
      const llmProvider = makeStubLlmProvider();
      const deps = makeDeps({ llmProvider });
      const pkg = makePackage({
        manifest: makeSkillManifest({
          llmUsage: [{
            purposeId: 'test-purpose',
            kind: 'generation',
            description: 'test',
            estimatedTokenBudget: null,
            modelPreference: null,
            temperatureHint: null,
          }],
        }),
        compiledModule: `exports.execute = async function(args, host) {
          const resp = await host.llm.complete({
            purposeId: "test-purpose",
            systemPrompt: "You are a test",
            messages: [{ role: "user", content: "hello" }],
          });
          return resp.text;
        };`,
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toBe('llm response');
      expect(result.llmCallCount).toBe(1);
    });

    it('tracks tool calls through host.tools', async () => {
      const toolRegistry = createToolRegistry();
      const manifest = makeToolManifest({ name: 'my_tool' });
      toolRegistry.register(makeStubToolHandler(manifest, { data: 'result' }));
      const deps = makeDeps({ toolRegistry });
      const pkg = makePackage({
        compiledModule: `exports.execute = async function(args, host) {
          const result = await host.tools.callTool("my_tool", {});
          return result;
        };`,
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.toolCallCount).toBe(1);
    });
  });

  describe('timeout handling', () => {
    it('returns timeout status when execution exceeds timeout', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        compiledModule: 'exports.execute = async function(args, host) { await new Promise(r => setTimeout(r, 10000)); return "done"; };',
      });
      const def = makeDefinition({ timeout: 50 });
      const result = await executeSkillModule(deps, def, pkg);
      expect(result.status).toBe('timeout');
      expect(result.error).toContain('timeout');
    });
  });

  describe('execution result structure', () => {
    it('includes executionId and skillId from definition', async () => {
      const deps = makeDeps();
      const def = makeDefinition();
      const pkg = makePackage({
        compiledModule: 'exports.execute = async function(args, host) { return "ok"; };',
      });
      const result = await executeSkillModule(deps, def, pkg);
      expect(result.executionId).toBe(def.executionId);
      expect(result.skillId).toBe(def.skillId);
    });

    it('measures totalDuration', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        compiledModule: 'exports.execute = async function(args, host) { return "ok"; };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.totalDuration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('workspace support', () => {
    it('rejects execution of required-workspace skill when no workspaceId is provided', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        manifest: { ...makeSkillManifest(), workspaceSupport: 'required' },
        compiledModule: 'exports.execute = async function(args, host) { return host.workspace.getState(); };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('requires an active workspace');
    });

    it('allows execution of required-workspace skill when workspaceId is provided', async () => {
      const mockService = {
        get: vi.fn().mockResolvedValue({ state: { data: 1 } }),
        update: vi.fn(),
        create: vi.fn(),
        list: vi.fn(),
        archive: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        setCurrentPhase: vi.fn(),
        setCurrentRole: vi.fn(),
        listArtifacts: vi.fn(),
        createArtifact: vi.fn(),
        updateArtifact: vi.fn(),
        listApprovalRefs: vi.fn(),
        attachApprovalRef: vi.fn(),
      };
      const deps = makeDeps({
        workspaceService: mockService,
        workspaceId: makeSkillId(),
      });
      const pkg = makePackage({
        manifest: { ...makeSkillManifest(), workspaceSupport: 'required' },
        compiledModule: 'exports.execute = async function(args, host) { return await host.workspace.getState(); };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toEqual({ data: 1 });
    });

    it('does not inject host.workspace when no workspaceId is provided', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        manifest: { ...makeSkillManifest(), workspaceSupport: 'optional' },
        compiledModule: 'exports.execute = async function(args, host) { return { hasWorkspace: !!host.workspace }; };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toEqual({ hasWorkspace: false });
    });

    it('injects host.workspace when workspaceId and service are provided', async () => {
      const mockService = {
        get: vi.fn().mockResolvedValue({ state: {} }),
        update: vi.fn(),
        create: vi.fn(),
        list: vi.fn(),
        archive: vi.fn(),
        pause: vi.fn(),
        resume: vi.fn(),
        setCurrentPhase: vi.fn(),
        setCurrentRole: vi.fn(),
        listArtifacts: vi.fn(),
        createArtifact: vi.fn(),
        updateArtifact: vi.fn(),
        listApprovalRefs: vi.fn(),
        attachApprovalRef: vi.fn(),
      };
      const deps = makeDeps({
        workspaceService: mockService,
        workspaceId: makeSkillId(),
      });
      const pkg = makePackage({
        manifest: { ...makeSkillManifest(), workspaceSupport: 'optional' },
        compiledModule: 'exports.execute = async function(args, host) { return { hasWorkspace: !!host.workspace }; };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
      expect(result.result).toEqual({ hasWorkspace: true });
    });

    it('allows stateless skills without workspace', async () => {
      const deps = makeDeps();
      const pkg = makePackage({
        manifest: { ...makeSkillManifest(), workspaceSupport: 'none' },
        compiledModule: 'exports.execute = async function(args, host) { return "ok"; };',
      });
      const result = await executeSkillModule(deps, makeDefinition(), pkg);
      expect(result.status).toBe('completed');
    });
  });
});
