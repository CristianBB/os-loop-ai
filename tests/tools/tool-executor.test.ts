import { describe, it, expect, beforeEach } from 'vitest';
import { executeTool } from '@/lib/tools/tool-executor';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { ToolExecutorDeps } from '@/lib/tools/tool-executor';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, IsoDateString, UUIDv7 } from '@/types';
import { createUnifiedPolicyEngine } from '@/lib/policy/unified-policy-engine';
import type { UnifiedPolicyEngine, UnifiedPolicyConfig } from '@/lib/policy/types';
import {
  makeToolManifest,
  makeToolExecutionRequest,
  makeStubToolHandler,
  makeFailingToolHandler,
  resetToolIdCounter,
} from './tools-test-helpers';

const TS = '2025-01-15T10:30:00.000Z' as IsoDateString;
let idCounter = 100;

function idGen(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

function tsGen(): IsoDateString {
  return TS;
}

describe('executeTool', () => {
  let registry: ToolRegistry;
  let eventBus: RuntimeEventBus;
  let emittedEvents: RuntimeEvent[];
  let deps: ToolExecutorDeps;

  beforeEach(() => {
    resetToolIdCounter();
    idCounter = 100;
    registry = createToolRegistry();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    emittedEvents = [];
    eventBus.subscribeAll((event) => emittedEvents.push(event));
    deps = { registry, eventBus, idGen, tsGen };
  });

  it('executes a tool successfully and returns completed result', async () => {
    const manifest = makeToolManifest();
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    const result = await executeTool(deps, request);

    expect(result.status).toBe('completed');
    expect(result.result).toEqual({ ok: true });
    expect(result.error).toBeNull();
    expect(result.duration).toBeGreaterThanOrEqual(0);
    expect(result.executionId).toBe(request.executionId);
    expect(result.toolId).toBe(manifest.id);
  });

  it('returns failed result for unknown toolId', async () => {
    const request = makeToolExecutionRequest({ toolId: 'nonexistent' });
    const result = await executeTool(deps, request);

    expect(result.status).toBe('failed');
    expect(result.error).toMatch(/not found/i);
  });

  it('returns failed result when input validation fails', async () => {
    const manifest = makeToolManifest({
      inputSchema: {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
      },
    });
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id, args: {} });
    const result = await executeTool(deps, request);

    expect(result.status).toBe('failed');
    expect(result.error).toMatch(/name/i);
  });

  it('returns failed result when handler throws', async () => {
    const manifest = makeToolManifest();
    const handler = makeFailingToolHandler(manifest, 'Something broke');
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    const result = await executeTool(deps, request);

    expect(result.status).toBe('failed');
    expect(result.error).toMatch(/something broke/i);
  });

  it('returns failed result when output validation fails', async () => {
    const manifest = makeToolManifest({
      outputSchema: {
        type: 'object',
        properties: { value: { type: 'number' } },
        required: ['value'],
      },
    });
    // Handler returns wrong output shape
    const handler = makeStubToolHandler(manifest, { wrong: 'shape' });
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    const result = await executeTool(deps, request);

    expect(result.status).toBe('failed');
    expect(result.error).toMatch(/output/i);
  });

  it('emits tool.started then tool.completed on success', async () => {
    const manifest = makeToolManifest();
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    await executeTool(deps, request);

    const types = emittedEvents.map((e) => e.type);
    expect(types).toContain('tool.started');
    expect(types).toContain('tool.completed');
    expect(types.indexOf('tool.started')).toBeLessThan(types.indexOf('tool.completed'));
  });

  it('emits tool.started then tool.failed on handler error', async () => {
    const manifest = makeToolManifest();
    const handler = makeFailingToolHandler(manifest);
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    await executeTool(deps, request);

    const types = emittedEvents.map((e) => e.type);
    expect(types).toContain('tool.started');
    expect(types).toContain('tool.failed');
  });

  it('emits tool.failed (not tool.started) for unknown toolId', async () => {
    const request = makeToolExecutionRequest({ toolId: 'nonexistent' });
    await executeTool(deps, request);

    const types = emittedEvents.map((e) => e.type);
    expect(types).toContain('tool.failed');
    expect(types).not.toContain('tool.started');
  });

  it('captures non-negative duration', async () => {
    const manifest = makeToolManifest();
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    const result = await executeTool(deps, request);

    expect(result.duration).toBeGreaterThanOrEqual(0);
  });

  it('requires approval for tools matching toolApprovalRequirements via unified policy engine', async () => {
    const manifest = makeToolManifest({
      permissions: [{ type: 'network', scope: 'http', description: 'Net access' }],
      networkRequirements: [
        { urlPattern: 'https://api.example.com/*', methods: ['GET'], description: 'Example' },
      ],
    });
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const policyEngine = createUnifiedPolicyEngine({
      policyConfigProvider: () => ({
        policySet: {
          id: '01942e8f-8e3a-7000-8000-000000000014' as UUIDv7,
          documentType: 'policy_set',
          memoryAcceptanceThresholds: {},
          toolApprovalRequirements: { [manifest.name]: true },
          dataSensitivityClassifications: {},
          autonomyLimits: {},
          version: 1,
          createdAt: TS,
          updatedAt: TS,
        },
        agentSettings: null,
        skillOverrides: {},
      }),
      eventBus,
      idGen,
      tsGen,
    });

    const depsWithPolicy = { ...deps, policyEngine };
    const request = makeToolExecutionRequest({ toolId: manifest.id });
    const result = await executeTool(depsWithPolicy, request);

    expect(result.status).toBe('failed');
    expect(result.error).toContain('Approval required');
  });

  it('denies blocked document modification via unified policy engine', async () => {
    const manifest = makeToolManifest({ name: 'self_modify_document' });
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const policyEngine = createUnifiedPolicyEngine({
      policyConfigProvider: () => ({
        policySet: null,
        agentSettings: null,
        skillOverrides: {},
      }),
      eventBus,
      idGen,
      tsGen,
    });

    const depsWithPolicy = { ...deps, policyEngine };
    const request = makeToolExecutionRequest({
      toolId: manifest.id,
      args: { documentType: 'boot_definition', patch: {} },
    });
    const result = await executeTool(depsWithPolicy, request);

    expect(result.status).toBe('failed');
    expect(result.error).toContain('Policy denied');
  });

  it('tool.started payload includes toolId, toolName, and args', async () => {
    const manifest = makeToolManifest({ name: 'my_tool' });
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id, args: { key: 'val' } });
    await executeTool(deps, request);

    const started = emittedEvents.find((e) => e.type === 'tool.started');
    expect(started).toBeDefined();
    expect(started!.payload).toEqual(
      expect.objectContaining({
        toolId: manifest.id,
        toolName: 'my_tool',
        args: { key: 'val' },
      }),
    );
  });

  it('tool.completed payload includes toolId, result, and duration', async () => {
    const manifest = makeToolManifest();
    const handler = makeStubToolHandler(manifest, { ok: true });
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    await executeTool(deps, request);

    const completed = emittedEvents.find((e) => e.type === 'tool.completed');
    expect(completed).toBeDefined();
    expect(completed!.payload).toEqual(
      expect.objectContaining({
        toolId: manifest.id,
        result: { ok: true },
        duration: expect.any(Number),
      }),
    );
  });

  it('tool.failed payload includes toolId, error, and duration', async () => {
    const manifest = makeToolManifest();
    const handler = makeFailingToolHandler(manifest, 'Boom');
    registry.register(handler);

    const request = makeToolExecutionRequest({ toolId: manifest.id });
    await executeTool(deps, request);

    const failed = emittedEvents.find((e) => e.type === 'tool.failed');
    expect(failed).toBeDefined();
    expect(failed!.payload).toEqual(
      expect.objectContaining({
        toolId: manifest.id,
        error: expect.stringContaining('Boom'),
        duration: expect.any(Number),
      }),
    );
  });
});
