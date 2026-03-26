import { describe, it, expect, beforeEach } from 'vitest';
import type {
  UUIDv7,
  IsoDateString,
  RuntimeEvent,
  McpServerConfig,
  McpCapabilityCacheRecord,
  McpDiscoveredTool,
  McpDiscoveredResource,
  McpDiscoveredPrompt,
} from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createMcpRegistry } from '@/lib/mcp/registry/mcp-registry';
import type { McpRegistry } from '@/lib/mcp/registry/mcp-registry';
import { createMcpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { McpConnectionManager, McpClient } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import { createMcpStore } from '@/stores/mcp-store';
import type { McpStore } from '@/stores/mcp-store';
import { createRuntimeGetCapabilityOverviewHandler } from '@/lib/tools/handlers/runtime/runtime-get-capability-overview';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { InMemoryRepository } from '@/lib/db/repositories/in-memory/in-memory-repository';
import { InMemoryFilesystemHandleRepository } from '@/lib/db/repositories/in-memory/in-memory-filesystem-handle.repository';
import type {
  McpServerConfigRepository,
  McpCapabilityCacheRepository,
  ScheduledTaskRepository,
} from '@/lib/db/repositories/interfaces';
import type { ScheduledTask } from '@/types';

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

class InMemoryScheduledTaskRepository
  extends InMemoryRepository<ScheduledTask>
  implements ScheduledTaskRepository
{
  async getEnabled(): Promise<ScheduledTask[]> {
    return [...this.store.values()].filter((t) => t.enabled);
  }
  async getDueBy(timestamp: IsoDateString): Promise<ScheduledTask[]> {
    return [...this.store.values()].filter(
      (t) => t.enabled && t.nextRunAt !== null && t.nextRunAt <= timestamp,
    );
  }
}

// --- Mock capabilities ---

const mockTools: McpDiscoveredTool[] = [
  { name: 'get_weather', description: 'Get weather for a location', inputSchema: { type: 'object', properties: { city: { type: 'string' } } } },
  { name: 'get_forecast', description: 'Get 5-day forecast', inputSchema: { type: 'object', properties: { city: { type: 'string' } } } },
];

const mockResources: McpDiscoveredResource[] = [
  { uri: 'weather://current', name: 'Current Weather', mimeType: 'application/json' },
];

const mockPrompts: McpDiscoveredPrompt[] = [
  { name: 'weather_report', description: 'Generate a weather report' },
];

function createMockMcpClient(): McpClient {
  return {
    async connect() {},
    async close() {},
    async listTools() { return { tools: mockTools }; },
    async listResources() { return { resources: mockResources }; },
    async listPrompts() { return { prompts: mockPrompts }; },
    async callTool() { return { content: [{ type: 'text', text: '{}' }] }; },
  };
}

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

describe('Server Capabilities Settings Integration', () => {
  let eventBus: RuntimeEventBus;
  let registry: McpRegistry;
  let connectionManager: McpConnectionManager;
  let store: McpStore;
  let capabilityCacheRepo: InMemoryMcpCapabilityCacheRepository;

  beforeEach(() => {
    counter = 0;

    const serverConfigRepo = new InMemoryMcpServerConfigRepository();
    capabilityCacheRepo = new InMemoryMcpCapabilityCacheRepository();

    eventBus = createRuntimeEventBus({ idGen, tsGen });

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

  it('connected server capabilities appear in store and capability overview tool', async () => {
    // Register a server
    const config = await store.getState().addServer({
      name: 'Weather MCP',
      url: 'https://weather.example.com/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 10000 },
    });

    const serverId = config.id;

    // Connect the server
    await store.getState().connectServer(serverId);

    // Verify store shows connected status and capabilities
    const state = store.getState();
    expect(state.connectionStatuses[serverId]).toBe('connected');

    const caps = state.serverCapabilities[serverId];
    expect(caps).toBeDefined();
    expect(caps!.tools).toHaveLength(2);
    expect(caps!.resources).toHaveLength(1);
    expect(caps!.prompts).toHaveLength(1);
    expect(caps!.tools[0]!.name).toBe('get_weather');
    expect(caps!.tools[1]!.name).toBe('get_forecast');

    // Now verify the capability overview tool returns this data
    const toolRegistry = createToolRegistry();
    const handleRepo = new InMemoryFilesystemHandleRepository();
    const taskRepo = new InMemoryScheduledTaskRepository();

    const overviewHandler = createRuntimeGetCapabilityOverviewHandler({
      toolRegistry,
      listMcpServers: () => {
        const allCaps = connectionManager.getAllConnectedCapabilities();
        const summaries: Array<{ serverId: string; name: string; status: 'connected'; toolCount: number }> = [];
        for (const [id, entry] of allCaps.entries()) {
          summaries.push({
            serverId: id,
            name: entry.serverName,
            status: 'connected',
            toolCount: entry.capabilities.tools.length,
          });
        }
        return summaries;
      },
      wakeLockManager: {
        isActive: () => false,
        activeRunId: () => null,
        acquire: async () => {},
        release: async () => {},
        dispose: () => {},
      },
      taskRepo,
      handleRepo,
    });

    const overview = (await overviewHandler.execute(
      {},
      { runId: 'run-1' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null },
    )) as Record<string, unknown>;

    expect(overview.mcpServers).toEqual([
      expect.objectContaining({
        serverId: serverId,
        name: 'Weather MCP',
        status: 'connected',
        toolCount: 2,
      }),
    ]);
    expect(overview.filesystemHandleCount).toBe(0);
    expect(overview.scheduledTaskCount).toBe(0);
  });

  it('inspect server returns capabilities after connection', () => {
    // Test inspect through store after connection
    // Register + connect inline
    const test = async () => {
      const config = await store.getState().addServer({
        name: 'Tools Server',
        url: 'https://tools.example.com/mcp',
        transportType: 'sse',
        enabled: true,
        headers: {},
        credentialBindingIds: [],
        reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 10000 },
      });

      await store.getState().connectServer(config.id);

      const inspected = store.getState().inspectServer(config.id);
      expect(inspected).toBeDefined();
      expect(inspected!.tools).toHaveLength(2);
      expect(inspected!.resources).toHaveLength(1);
      expect(inspected!.prompts).toHaveLength(1);
    };

    return test();
  });
});
