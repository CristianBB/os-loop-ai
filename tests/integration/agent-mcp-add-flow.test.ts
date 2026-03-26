import { describe, it, expect, beforeEach } from 'vitest';
import type {
  UUIDv7,
  IsoDateString,
  RuntimeEvent,
  McpServerConfig,
  McpServerCapabilities,
  McpServerConnectionStatus,
  McpCapabilityCacheRecord,
} from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createMcpRegistry } from '@/lib/mcp/registry/mcp-registry';
import type { McpRegistry } from '@/lib/mcp/registry/mcp-registry';
import { createMcpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { McpConnectionManager, McpClient } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import { createMcpStore } from '@/stores/mcp-store';
import type { McpStore } from '@/stores/mcp-store';
import { createMcpRequestAddServerHandler } from '@/lib/tools/handlers/runtime/mcp-request-add-server';
import { InMemoryRepository } from '@/lib/db/repositories/in-memory/in-memory-repository';
import type {
  McpServerConfigRepository,
  McpCapabilityCacheRepository,
} from '@/lib/db/repositories/interfaces';

// --- In-memory repos ---

class InMemoryMcpServerConfigRepository
  extends InMemoryRepository<McpServerConfig>
  implements McpServerConfigRepository
{
  async getByName(name: string): Promise<McpServerConfig | undefined> {
    return [...this.store.values()].find((s) => s.name === name);
  }
  async getEnabled(): Promise<McpServerConfig[]> {
    return [...this.store.values()].filter((s) => s.enabled);
  }
}

class InMemoryMcpCapabilityCacheRepository
  extends InMemoryRepository<McpCapabilityCacheRecord>
  implements McpCapabilityCacheRepository
{
  async getByServerId(serverId: UUIDv7): Promise<McpCapabilityCacheRecord | undefined> {
    return [...this.store.values()].find((r) => r.serverId === serverId);
  }
  async deleteByServerId(serverId: UUIDv7): Promise<void> {
    for (const [id, record] of this.store) {
      if (record.serverId === serverId) this.store.delete(id);
    }
  }
}

// --- Mock MCP client ---

function createMockMcpClient(): McpClient {
  return {
    async connect() {},
    async close() {},
    async listTools() { return { tools: [] }; },
    async listResources() { return { resources: [] }; },
    async listPrompts() { return { prompts: [] }; },
    async callTool() { return { content: [{ type: 'text', text: '{}' }] }; },
  };
}

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

describe('Agent MCP Add Flow Integration', () => {
  let eventBus: RuntimeEventBus;
  let registry: McpRegistry;
  let connectionManager: McpConnectionManager;
  let store: McpStore;
  let events: RuntimeEvent[];

  beforeEach(() => {
    counter = 0;
    events = [];

    const serverConfigRepo = new InMemoryMcpServerConfigRepository();
    const capabilityCacheRepo = new InMemoryMcpCapabilityCacheRepository();

    eventBus = createRuntimeEventBus({ idGen, tsGen });
    eventBus.subscribeAll((e) => events.push(e));

    registry = createMcpRegistry({
      serverConfigRepo,
      capabilityCacheRepo,
      idGen,
      tsGen,
    });

    connectionManager = createMcpConnectionManager({
      registry,
      capabilityCacheRepo,
      eventBus,
      resolveCredential: async () => null,
      createClient: () => createMockMcpClient(),
      createTransport: () => ({ close: async () => {} }) as never,
      idGen,
      tsGen,
    });

    store = createMcpStore({ registry, connectionManager, eventBus });
  });

  it('tool emits event → store receives proposal → accept registers server', async () => {
    const handler = createMcpRequestAddServerHandler({ eventBus, idGen, tsGen });

    // Call the tool handler as the agent would
    const result = await handler.execute(
      {
        name: 'Weather API',
        url: 'https://weather.example.com/mcp',
        transportType: 'streamable-http',
        reason: 'Need weather data for travel planning',
      },
      { runId: 'run-1' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null },
    );

    expect(result).toEqual({
      requested: true,
      message: expect.stringContaining('Server addition proposed to user for approval'),
    });

    // Verify the event was emitted
    const addEvent = events.find((e) => e.type === 'mcp.server_addition_requested');
    expect(addEvent).toBeDefined();
    expect(addEvent!.payload).toEqual(
      expect.objectContaining({
        proposedName: 'Weather API',
        proposedUrl: 'https://weather.example.com/mcp',
        proposedTransportType: 'streamable-http',
        reason: 'Need weather data for travel planning',
      }),
    );

    // Verify the store's pendingServerProposal is set via event subscription
    const state = store.getState();
    expect(state.pendingServerProposal).toEqual(
      expect.objectContaining({
        name: 'Weather API',
        url: 'https://weather.example.com/mcp',
        transportType: 'streamable-http',
        enabled: true,
      }),
    );

    // User accepts the proposal
    await store.getState().acceptProposal();

    const afterAccept = store.getState();
    expect(afterAccept.pendingServerProposal).toBeNull();
    expect(afterAccept.servers).toHaveLength(1);
    expect(afterAccept.servers[0]!.name).toBe('Weather API');
    expect(afterAccept.servers[0]!.url).toBe('https://weather.example.com/mcp');

    // Verify server is in the registry
    const registeredServers = await registry.listServers();
    expect(registeredServers).toHaveLength(1);
    expect(registeredServers[0]!.name).toBe('Weather API');
  });

  it('dismissing proposal clears it without registering', async () => {
    const handler = createMcpRequestAddServerHandler({ eventBus, idGen, tsGen });

    await handler.execute(
      {
        name: 'Dismissed Server',
        url: 'https://dismissed.example.com/mcp',
        transportType: 'sse',
        reason: 'Test dismiss flow',
      },
      { runId: 'run-2' as UUIDv7, executionId: 'exec-2' as UUIDv7, policySet: null },
    );

    expect(store.getState().pendingServerProposal).not.toBeNull();

    store.getState().dismissProposal();

    expect(store.getState().pendingServerProposal).toBeNull();
    expect(store.getState().servers).toHaveLength(0);

    const registeredServers = await registry.listServers();
    expect(registeredServers).toHaveLength(0);
  });
});
