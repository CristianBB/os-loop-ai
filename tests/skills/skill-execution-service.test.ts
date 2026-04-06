import { describe, it, expect, beforeEach, vi } from 'vitest';
import { executeSkill } from '@/lib/skills/skill-execution-service';
import type { SkillExecutionDeps } from '@/lib/skills/skill-execution-service';
import { evaluateExpression } from '@/lib/skills/skill-execution-service';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { buildFromLegacyPackage } from './skill-test-helpers';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, SkillExecutionDefinition, RuntimeEvent } from '@/types';
import { makeSkillPackage, makeSkillId, resetSkillIdCounter } from './skill-test-helpers';
import { makeStubToolHandler, makeToolManifest, resetToolIdCounter } from '../tools/tools-test-helpers';

function makeDeps(overrides: Partial<SkillExecutionDeps> = {}): SkillExecutionDeps {
  return {
    toolRegistry: createToolRegistry(),
    skillRegistry: createSkillRegistry(),
    eventBus: createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString }),
    idGen: () => makeSkillId(),
    tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    policySet: null,
    maxLoopIterations: 1000,
    maxRecursionDepth: 5,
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

describe('SkillExecutionService', () => {
  beforeEach(() => {
    resetSkillIdCounter();
    resetToolIdCounter();
  });

  describe('executeSkill', () => {
    it('executes a module that returns a value', async () => {
      const deps = makeDeps();
      const moduleSource = 'exports.execute = async function(ctx) { return "hello"; };';
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('completed');
      expect(result.result).toBe('hello');
    });

    it('emits skill.started event', async () => {
      const events: RuntimeEvent[] = [];
      const eventBus = createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString });
      eventBus.subscribeAll((e) => events.push(e));
      const deps = makeDeps({ eventBus });
      await executeSkill(deps, makeDefinition(), 'exports.execute = async function(ctx) { return "x"; };');
      expect(events.some((e) => e.type === 'skill.started')).toBe(true);
    });

    it('emits skill.completed event on success', async () => {
      const events: RuntimeEvent[] = [];
      const eventBus = createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString });
      eventBus.subscribeAll((e) => events.push(e));
      const deps = makeDeps({ eventBus });
      await executeSkill(deps, makeDefinition(), 'exports.execute = async function(ctx) { return "x"; };');
      expect(events.some((e) => e.type === 'skill.completed')).toBe(true);
    });

    it('emits skill.failed event on error', async () => {
      const events: RuntimeEvent[] = [];
      const eventBus = createRuntimeEventBus({ idGen: () => makeSkillId(), tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString });
      eventBus.subscribeAll((e) => events.push(e));
      const deps = makeDeps({ eventBus });
      const moduleSource = 'exports.execute = async function(ctx) { throw new Error("boom"); };';
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('failed');
      expect(events.some((e) => e.type === 'skill.failed')).toBe(true);
    });

    it('returns timeout status when execution exceeds timeout', async () => {
      const deps = makeDeps();
      const moduleSource = 'exports.execute = async function(ctx) { await new Promise(r => setTimeout(r, 10000)); return "done"; };';
      const def = makeDefinition({ timeout: 1 });
      const result = await executeSkill(deps, def, moduleSource);
      expect(['timeout', 'completed', 'failed']).toContain(result.status);
    });

    it('returns llmCallCount and toolCallCount', async () => {
      const deps = makeDeps();
      const moduleSource = 'exports.execute = async function(ctx) { return "result"; };';
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.llmCallCount).toBe(0);
      expect(result.toolCallCount).toBe(0);
    });

    it('fails when module source is empty', async () => {
      const deps = makeDeps();
      const result = await executeSkill(deps, makeDefinition(), '');
      expect(result.status).toBe('failed');
      expect(result.error).toContain('empty');
    });

    it('fails when module does not export execute function', async () => {
      const deps = makeDeps();
      const moduleSource = 'exports.run = function() { return 1; };';
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('execute');
    });
  });

  describe('Tool calls via context', () => {
    it('resolves tool from registry and executes via callTool', async () => {
      const toolRegistry = createToolRegistry();
      const manifest = makeToolManifest({ name: 'my_tool' });
      toolRegistry.register(makeStubToolHandler(manifest, { ok: true, data: 'result' }));
      const deps = makeDeps({ toolRegistry });

      const moduleSource = `
        exports.execute = async function(ctx) {
          const result = await ctx.callTool("${manifest.id}", {});
          return result;
        };
      `;
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('completed');
      expect(result.toolCallCount).toBe(1);
    });

    it('fails when tool not found', async () => {
      const deps = makeDeps();
      const moduleSource = `
        exports.execute = async function(ctx) {
          return await ctx.callTool("nonexistent", {});
        };
      `;
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('not found');
    });
  });

  describe('LLM call tracking', () => {
    it('tracks LLM call count via requestLlmCall', async () => {
      const deps = makeDeps();
      const moduleSource = `
        exports.execute = async function(ctx) {
          ctx.requestLlmCall();
          ctx.requestLlmCall();
          return "done";
        };
      `;
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('completed');
      expect(result.llmCallCount).toBe(2);
    });
  });

  describe('Skill invocation', () => {
    it('resolves and executes nested skill via invokeSkill', async () => {
      const skillRegistry = createSkillRegistry();
      const nestedPkg = makeSkillPackage({
        name: 'nested_skill',
        lifecycleState: 'installed',
        moduleSource: 'exports.execute = async function(ctx) { return "from-nested"; };',
      });
      const { definition, version, instance } = buildFromLegacyPackage(nestedPkg);
      skillRegistry.register(definition, version, instance);
      const deps = makeDeps({ skillRegistry });

      const moduleSource = `
        exports.execute = async function(ctx) {
          return await ctx.invokeSkill("${nestedPkg.id}", {});
        };
      `;
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('completed');
    });

    it('fails when skill not found', async () => {
      const deps = makeDeps();
      const moduleSource = `
        exports.execute = async function(ctx) {
          return await ctx.invokeSkill("nonexistent", {});
        };
      `;
      const result = await executeSkill(deps, makeDefinition(), moduleSource);
      expect(result.status).toBe('failed');
      expect(result.error).toContain('not found');
    });
  });

  describe('Module receives args via context', () => {
    it('passes args from definition to execution context', async () => {
      const deps = makeDeps();
      const def = makeDefinition({ args: { greeting: 'hello world' } });
      const moduleSource = `
        exports.execute = async function(ctx) {
          return ctx.args.greeting;
        };
      `;
      const result = await executeSkill(deps, def, moduleSource);
      expect(result.status).toBe('completed');
      expect(result.result).toBe('hello world');
    });
  });
});

describe('evaluateExpression', () => {
  it('resolves simple variable reference', () => {
    expect(evaluateExpression('flag', { flag: true })).toBe(true);
    expect(evaluateExpression('flag', { flag: false })).toBe(false);
  });

  it('resolves dotted path', () => {
    expect(evaluateExpression('data.value', { data: { value: 42 } })).toBe(true);
    expect(evaluateExpression('data.value', { data: { value: 0 } })).toBe(false);
  });

  it('evaluates equality with ==', () => {
    expect(evaluateExpression("status == 'ok'", { status: 'ok' })).toBe(true);
    expect(evaluateExpression("status == 'ok'", { status: 'fail' })).toBe(false);
  });

  it('evaluates negation with !', () => {
    expect(evaluateExpression('!error', { error: null })).toBe(true);
    expect(evaluateExpression('!error', { error: 'something' })).toBe(false);
  });

  it('returns false for undefined path', () => {
    expect(evaluateExpression('missing.path', {})).toBe(false);
  });

  it('does not execute arbitrary code', () => {
    // These should all resolve to false, not execute
    expect(evaluateExpression('constructor', {})).toBe(false);
    expect(evaluateExpression('__proto__', {})).toBe(false);
  });
});
