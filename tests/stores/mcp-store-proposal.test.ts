import { describe, it, expect, vi } from 'vitest';
import { createMcpStore } from '@/stores/mcp-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { DuplicateMcpServerUrlError } from '@/lib/mcp/registry/mcp-registry';
import type { UUIDv7, IsoDateString, McpServerConfig, McpServerCapabilities } from '@/types';

// Stubs
let idCounter = 0;
const idGen = () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => '2025-03-01T00:00:00.000Z' as IsoDateString;

function makeRegistry() {
  const servers: McpServerConfig[] = [];
  return {
    registerServer: vi.fn(async (input: any) => {
      const config = { id: idGen(), ...input, createdAt: tsGen(), updatedAt: tsGen() } as McpServerConfig;
      servers.push(config);
      return config;
    }),
    listServers: vi.fn(async () => servers),
    getServer: vi.fn(async (id: string) => servers.find(s => s.id === id)),
    removeServer: vi.fn(async () => {}),
    updateServer: vi.fn(async () => ({} as McpServerConfig)),
    getEnabledServers: vi.fn(async () => servers.filter(s => s.enabled)),
  };
}

function makeConnectionManager() {
  return {
    connect: vi.fn(async () => ({ tools: [], resources: [], prompts: [] } as McpServerCapabilities)),
    disconnect: vi.fn(async () => {}),
    getStatus: vi.fn(() => 'disconnected' as const),
    getCapabilities: vi.fn(() => null),
    connectEnabledServers: vi.fn(async () => {}),
    callTool: vi.fn(async () => ({})),
  };
}

describe('McpStore – proposal feature', () => {
  it('pendingServerProposal is null initially', () => {
    const eventBus = createRuntimeEventBus({ idGen, tsGen });
    const store = createMcpStore({
      registry: makeRegistry(),
      connectionManager: makeConnectionManager(),
      eventBus,
    });

    expect(store.getState().pendingServerProposal).toBeNull();
  });

  it('event bus subscription populates pendingServerProposal', () => {
    const eventBus = createRuntimeEventBus({ idGen, tsGen });
    const store = createMcpStore({
      registry: makeRegistry(),
      connectionManager: makeConnectionManager(),
      eventBus,
    });

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server_addition_requested',
      payload: {
        proposedName: 'test-server',
        proposedUrl: 'https://example.com/mcp',
        proposedTransportType: 'streamable-http',
        reason: 'needed for testing',
      },
    });

    const proposal = store.getState().pendingServerProposal;
    expect(proposal).not.toBeNull();
    expect(proposal!.name).toBe('test-server');
    expect(proposal!.url).toBe('https://example.com/mcp');
    expect(proposal!.transportType).toBe('streamable-http');
    expect(proposal!.enabled).toBe(true);
  });

  it('dismissProposal clears the proposal', () => {
    const eventBus = createRuntimeEventBus({ idGen, tsGen });
    const store = createMcpStore({
      registry: makeRegistry(),
      connectionManager: makeConnectionManager(),
      eventBus,
    });

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server_addition_requested',
      payload: {
        proposedName: 'test-server',
        proposedUrl: 'https://example.com/mcp',
        proposedTransportType: 'sse',
        reason: 'needed',
      },
    });

    expect(store.getState().pendingServerProposal).not.toBeNull();

    store.getState().dismissProposal();

    expect(store.getState().pendingServerProposal).toBeNull();
  });

  it('acceptProposal registers the server and clears proposal', async () => {
    const eventBus = createRuntimeEventBus({ idGen, tsGen });
    const registry = makeRegistry();
    const store = createMcpStore({
      registry,
      connectionManager: makeConnectionManager(),
      eventBus,
    });

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server_addition_requested',
      payload: {
        proposedName: 'my-server',
        proposedUrl: 'https://example.com/mcp',
        proposedTransportType: 'streamable-http',
        reason: 'agent wants it',
      },
    });

    expect(store.getState().pendingServerProposal).not.toBeNull();

    await store.getState().acceptProposal();

    expect(store.getState().pendingServerProposal).toBeNull();
    expect(registry.registerServer).toHaveBeenCalledTimes(1);
    expect(registry.registerServer).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'my-server', url: 'https://example.com/mcp' }),
    );
    expect(store.getState().servers).toHaveLength(1);
    expect(store.getState().servers[0].name).toBe('my-server');
  });

  it('acceptProposal keeps the proposal and exposes an error when the URL already exists', async () => {
    const eventBus = createRuntimeEventBus({ idGen, tsGen });
    const registry = makeRegistry();
    const existingServer = {
      id: idGen(),
      name: 'existing-server',
      url: 'https://example.com/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      createdAt: tsGen(),
      updatedAt: tsGen(),
    } as McpServerConfig;
    registry.registerServer.mockRejectedValueOnce(
      new DuplicateMcpServerUrlError(existingServer.url, existingServer),
    );

    const store = createMcpStore({
      registry,
      connectionManager: makeConnectionManager(),
      eventBus,
    });

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server_addition_requested',
      payload: {
        proposedName: 'duplicate-server',
        proposedUrl: 'https://example.com/mcp/',
        proposedTransportType: 'streamable-http',
        reason: 'agent wants it',
      },
    });

    await store.getState().acceptProposal();

    expect(store.getState().pendingServerProposal).toEqual(
      expect.objectContaining({ url: 'https://example.com/mcp/' }),
    );
    expect(store.getState().error).toContain('already configured');
    expect(store.getState().servers).toHaveLength(0);
  });
});
