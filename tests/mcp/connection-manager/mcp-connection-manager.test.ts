import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createMcpConnectionManager, type McpClient } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import { createMcpRegistry } from '@/lib/mcp/registry/mcp-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  makeMcpId,
  makeTimestamp,
  resetMcpIdCounter,
  makeInMemoryMcpServerConfigRepo,
  makeInMemoryMcpCapabilityCacheRepo,
  makeMcpDiscoveredTool,
} from '../mcp-test-helpers';
import type { McpTransport } from '@/lib/mcp/connection-manager/mcp-transport-factory';
import type { UUIDv7 } from '@/types';

function makeMockClient(): McpClient {
  return {
    connect: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    listTools: vi.fn().mockResolvedValue({ tools: [makeMcpDiscoveredTool()] }),
    listResources: vi.fn().mockResolvedValue({ resources: [] }),
    listPrompts: vi.fn().mockResolvedValue({ prompts: [] }),
    callTool: vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: '{"ok":true}' }],
      isError: false,
    }),
  };
}

function makeMockTransport(): McpTransport {
  return {
    start: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

describe('McpConnectionManager', () => {
  let serverConfigRepo: ReturnType<typeof makeInMemoryMcpServerConfigRepo>;
  let capabilityCacheRepo: ReturnType<typeof makeInMemoryMcpCapabilityCacheRepo>;
  let mockClient: McpClient;

  beforeEach(() => {
    resetMcpIdCounter();
    serverConfigRepo = makeInMemoryMcpServerConfigRepo();
    capabilityCacheRepo = makeInMemoryMcpCapabilityCacheRepo();
    mockClient = makeMockClient();
  });

  function makeManager() {
    const registry = createMcpRegistry({
      serverConfigRepo,
      capabilityCacheRepo,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const eventBus = createRuntimeEventBus({
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    return {
      manager: createMcpConnectionManager({
        registry,
        capabilityCacheRepo,
        eventBus,
        resolveCredential: vi.fn().mockResolvedValue(null),
        createClient: () => mockClient,
        createTransport: () => makeMockTransport(),
        idGen: makeMcpId,
        tsGen: makeTimestamp,
      }),
      registry,
      eventBus,
    };
  }

  it('connects to a server and discovers capabilities', async () => {
    const { manager, registry } = makeManager();

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const capabilities = await manager.connect(config.id);

    expect(capabilities.tools).toHaveLength(1);
    expect(capabilities.tools[0].name).toBe('list_items');
    expect(mockClient.connect).toHaveBeenCalledOnce();
    expect(mockClient.listTools).toHaveBeenCalledOnce();
  });

  it('returns connected status after connect', async () => {
    const { manager, registry } = makeManager();

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    expect(manager.getStatus(config.id)).toBe('disconnected');

    await manager.connect(config.id);

    expect(manager.getStatus(config.id)).toBe('connected');
  });

  it('caches capabilities in the cache repository', async () => {
    const { manager, registry } = makeManager();

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await manager.connect(config.id);

    const cached = await capabilityCacheRepo.getByServerId(config.id);
    expect(cached).toBeDefined();
    expect(cached!.capabilities.tools).toHaveLength(1);
  });

  it('disconnect cleans up and reports disconnected status', async () => {
    const { manager, registry } = makeManager();

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await manager.connect(config.id);
    await manager.disconnect(config.id);

    expect(manager.getStatus(config.id)).toBe('disconnected');
    expect(mockClient.close).toHaveBeenCalledOnce();
  });

  it('emits mcp.server.connected event on connect', async () => {
    const { manager, registry, eventBus } = makeManager();
    const events: unknown[] = [];
    eventBus.subscribe('mcp.server.connected', (e) => events.push(e));

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await manager.connect(config.id);

    expect(events).toHaveLength(1);
  });

  it('emits mcp.server.error on connection failure', async () => {
    const failingClient = makeMockClient();
    (failingClient.connect as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('Connection refused'));

    const registry = createMcpRegistry({
      serverConfigRepo,
      capabilityCacheRepo,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const eventBus = createRuntimeEventBus({
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const manager = createMcpConnectionManager({
      registry,
      capabilityCacheRepo,
      eventBus,
      resolveCredential: vi.fn().mockResolvedValue(null),
      createClient: () => failingClient,
      createTransport: () => makeMockTransport(),
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const errorEvents: unknown[] = [];
    eventBus.subscribe('mcp.server.error', (e) => errorEvents.push(e));

    const config = await registry.registerServer({
      name: 'broken',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 0, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await expect(manager.connect(config.id)).rejects.toThrow('Connection refused');
    expect(errorEvents).toHaveLength(1);
  });

  it('getAllConnectedCapabilities returns only connected servers', async () => {
    const { manager, registry } = makeManager();

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await manager.connect(config.id);

    const all = manager.getAllConnectedCapabilities();
    expect(all.size).toBe(1);
    expect(all.get(config.id)!.serverName).toBe('github');
  });

  it('callTool delegates to MCP client and parses JSON result', async () => {
    const { manager, registry } = makeManager();

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await manager.connect(config.id);

    const result = await manager.callTool(config.id, 'list_items', { filter: 'all' });
    expect(result).toEqual({ ok: true });
    expect(mockClient.callTool).toHaveBeenCalledWith({
      name: 'list_items',
      arguments: { filter: 'all' },
    });
  });

  it('callTool throws on MCP error response', async () => {
    const errorClient = makeMockClient();
    (errorClient.callTool as ReturnType<typeof vi.fn>).mockResolvedValue({
      content: [{ type: 'text', text: 'Not found' }],
      isError: true,
    });

    const registry = createMcpRegistry({
      serverConfigRepo,
      capabilityCacheRepo,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const manager = createMcpConnectionManager({
      registry,
      capabilityCacheRepo,
      eventBus: createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp }),
      resolveCredential: vi.fn().mockResolvedValue(null),
      createClient: () => errorClient,
      createTransport: () => makeMockTransport(),
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 0, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await manager.connect(config.id);

    await expect(manager.callTool(config.id, 'list_items', {})).rejects.toThrow('MCP tool error');
  });

  it('callTool throws when server is not connected', async () => {
    const { manager } = makeManager();

    await expect(
      manager.callTool('nonexistent' as UUIDv7, 'tool', {}),
    ).rejects.toThrow('not connected');
  });

  it('disconnectAll cleans up all connections', async () => {
    const { manager, registry } = makeManager();

    const config1 = await registry.registerServer({
      name: 'server_a',
      url: 'http://localhost:3100/a',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const config2 = await registry.registerServer({
      name: 'server_b',
      url: 'http://localhost:3100/b',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await manager.connect(config1.id);
    await manager.connect(config2.id);

    expect(manager.getAllConnectedCapabilities().size).toBe(2);

    await manager.disconnectAll();

    expect(manager.getAllConnectedCapabilities().size).toBe(0);
  });
});
