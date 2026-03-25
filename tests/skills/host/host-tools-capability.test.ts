import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHostTools } from '@/lib/skills/host/host-tools-capability';
import type { HostToolsDeps } from '@/lib/skills/host/host-tools-capability';
import type { ToolRegistry, ToolRegistration } from '@/lib/tools/tool-registry';
import type { ToolHandler } from '@/lib/tools/tool-handler';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, UUIDv7, IsoDateString, ToolDefinition } from '@/types';

function createMockEventBus(): RuntimeEventBus & { events: RuntimeEvent[] } {
  const events: RuntimeEvent[] = [];
  return {
    events,
    subscribe: vi.fn(() => () => {}),
    subscribeAll: vi.fn(() => () => {}),
    emit: vi.fn((e) => events.push(e)),
  };
}

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let counter = 0;
const idGen = () => `id-${++counter}` as UUIDv7;
const tsGen = () => ts;

/**
 * Creates a mock tool registry that skips manifest validation.
 * The real registry rejects names with colons (e.g. "skill:my_skill:search"),
 * but createHostTools intentionally produces namespaced names with colons.
 */
function createMockToolRegistry(): ToolRegistry {
  const byId = new Map<string, ToolRegistration>();
  const byName = new Map<string, ToolRegistration>();

  return {
    register(handler: ToolHandler): void {
      const reg: ToolRegistration = { handler, manifest: handler.manifest };
      byId.set(handler.manifest.id, reg);
      byName.set(handler.manifest.name, reg);
    },
    resolve(toolId: string): ToolRegistration | undefined {
      return byId.get(toolId);
    },
    resolveByName(name: string): ToolRegistration | undefined {
      return byName.get(name);
    },
    list(): ToolRegistration[] {
      return [...byId.values()];
    },
    summaries() {
      return [...byId.values()].map(({ manifest }) => ({
        id: manifest.id,
        name: manifest.name,
        description: manifest.description,
      }));
    },
  };
}

function makeDeps(overrides: Partial<HostToolsDeps> = {}): HostToolsDeps {
  return {
    toolRegistry: createMockToolRegistry(),
    eventBus: createMockEventBus(),
    skillId: 'skill-1' as UUIDv7,
    skillName: 'my_skill',
    runId: 'run-1' as UUIDv7,
    executionId: 'exec-1' as UUIDv7,
    idGen,
    tsGen,
    onToolCall: vi.fn(),
    ...overrides,
  };
}

function makeToolDefinition(name = 'search', description = 'Search for items'): ToolDefinition {
  return {
    name,
    description,
    inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  };
}

describe('createHostTools', () => {
  beforeEach(() => {
    counter = 0;
  });

  it('registerTool registers tool with namespaced name', () => {
    const deps = makeDeps();
    const tools = createHostTools(deps);
    const handler = vi.fn().mockResolvedValue({ results: [] });

    tools.registerTool(makeToolDefinition('search'), handler);

    const registration = deps.toolRegistry.resolveByName('skill:my_skill:search');
    expect(registration).toBeDefined();
    expect(registration!.manifest.name).toBe('skill:my_skill:search');
    expect(registration!.manifest.description).toBe('Search for items');
  });

  it('registerTool emits skill.tool.registered event', () => {
    const eventBus = createMockEventBus();
    const deps = makeDeps({ eventBus });
    const tools = createHostTools(deps);

    tools.registerTool(makeToolDefinition('fetch_data'), vi.fn().mockResolvedValue({}));

    expect(eventBus.events).toHaveLength(1);
    const event = eventBus.events[0];
    expect(event.type).toBe('skill.tool.registered');
    expect(event.payload).toEqual({
      skillId: 'skill-1',
      toolName: 'skill:my_skill:fetch_data',
    });
  });

  it('callTool calls registered tool', async () => {
    const deps = makeDeps();
    const tools = createHostTools(deps);
    const handler = vi.fn().mockResolvedValue({ found: true });

    tools.registerTool(makeToolDefinition('lookup'), handler);

    const result = await tools.callTool('lookup', { query: 'test' });
    expect(result).toEqual({ found: true });
  });

  it('callTool throws for unknown tool', async () => {
    const deps = makeDeps();
    const tools = createHostTools(deps);

    await expect(tools.callTool('nonexistent', {})).rejects.toThrow(
      'Tool "nonexistent" not found in registry',
    );
  });

  it('onToolCall counter is called', async () => {
    const onToolCall = vi.fn();
    const deps = makeDeps({ onToolCall });
    const tools = createHostTools(deps);
    const handler = vi.fn().mockResolvedValue('ok');

    tools.registerTool(makeToolDefinition('ping'), handler);

    await tools.callTool('ping', {});
    expect(onToolCall).toHaveBeenCalledTimes(1);

    await tools.callTool('ping', {});
    expect(onToolCall).toHaveBeenCalledTimes(2);
  });

  it('registerTool sets correct inputSchema on the manifest', () => {
    const deps = makeDeps();
    const tools = createHostTools(deps);
    const def: ToolDefinition = {
      name: 'analyze',
      description: 'Analyze data',
      inputSchema: { type: 'object', properties: { data: { type: 'array' } }, required: ['data'] },
    };

    tools.registerTool(def, vi.fn().mockResolvedValue({}));

    const registration = deps.toolRegistry.resolveByName('skill:my_skill:analyze');
    expect(registration!.manifest.inputSchema).toEqual(def.inputSchema);
  });

  it('callTool passes execution context with runId and executionId', async () => {
    const registry = createMockToolRegistry();
    const deps = makeDeps({ toolRegistry: registry });
    const tools = createHostTools(deps);

    // Register a tool directly in the mock registry to inspect what callTool passes
    const executeSpy = vi.fn().mockResolvedValue('result');
    registry.register({
      manifest: {
        id: idGen(),
        name: 'skill:my_skill:direct_tool',
        description: 'Direct tool',
        version: '1.0.0',
        inputSchema: { type: 'object', properties: {} },
        outputSchema: { type: 'object', properties: {} },
        permissions: [],
        requiredBindings: [],
        networkRequirements: [],
      },
      execute: executeSpy,
    });

    await tools.callTool('direct_tool', { foo: 'bar' });

    expect(executeSpy).toHaveBeenCalledWith(
      { foo: 'bar' },
      expect.objectContaining({
        runId: 'run-1',
        executionId: 'exec-1',
      }),
    );
  });
});
