import type {
  UUIDv7,
  IsoDateString,
  McpServerConfig,
  McpCapabilityCacheRecord,
  McpServerCapabilities,
  McpDiscoveredTool,
  McpReconnectPolicy,
} from '@/types';

let idCounter = 0;

export function makeMcpId(): UUIDv7 {
  return `01942e8f-cc00-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function resetMcpIdCounter(): void {
  idCounter = 0;
}

export function makeTimestamp(): IsoDateString {
  return '2025-06-01T00:00:00.000Z' as IsoDateString;
}

export function makeReconnectPolicy(overrides: Partial<McpReconnectPolicy> = {}): McpReconnectPolicy {
  return {
    maxRetries: 3,
    baseDelayMs: 1000,
    maxDelayMs: 30000,
    ...overrides,
  };
}

export function makeMcpServerConfig(overrides: Partial<McpServerConfig> = {}): McpServerConfig {
  return {
    id: makeMcpId(),
    name: 'test_server',
    url: 'http://localhost:3100/mcp',
    transportType: 'streamable-http',
    enabled: true,
    headers: {},
    credentialBindingIds: [],
    reconnectPolicy: makeReconnectPolicy(),
    createdAt: makeTimestamp(),
    updatedAt: makeTimestamp(),
    ...overrides,
  };
}

export function makeMcpDiscoveredTool(overrides: Partial<McpDiscoveredTool> = {}): McpDiscoveredTool {
  return {
    name: 'list_items',
    description: 'Lists all items',
    inputSchema: {
      type: 'object',
      properties: {
        filter: { type: 'string', description: 'Optional filter' },
      },
      required: [],
    },
    ...overrides,
  };
}

export function makeMcpCapabilities(overrides: Partial<McpServerCapabilities> = {}): McpServerCapabilities {
  return {
    tools: [makeMcpDiscoveredTool()],
    resources: [],
    prompts: [],
    ...overrides,
  };
}

export function makeMcpCapabilityCacheRecord(
  overrides: Partial<McpCapabilityCacheRecord> = {},
): McpCapabilityCacheRecord {
  return {
    id: makeMcpId(),
    serverId: makeMcpId(),
    capabilities: makeMcpCapabilities(),
    discoveredAt: makeTimestamp(),
    ...overrides,
  };
}

export function makeInMemoryMcpServerConfigRepo() {
  const store = new Map<string, McpServerConfig>();

  return {
    async get(id: string) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(entity: McpServerConfig) { store.set(entity.id, entity); return entity.id; },
    async bulkPut(entities: McpServerConfig[]) { entities.forEach(e => store.set(e.id, e)); return entities.map(e => e.id); },
    async delete(id: string) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByName(name: string) { return [...store.values()].find(s => s.name === name); },
    async getEnabled() { return [...store.values()].filter(s => s.enabled); },
  };
}

export function makeInMemoryMcpCapabilityCacheRepo() {
  const store = new Map<string, McpCapabilityCacheRecord>();

  return {
    async get(id: string) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(entity: McpCapabilityCacheRecord) { store.set(entity.id, entity); return entity.id; },
    async bulkPut(entities: McpCapabilityCacheRecord[]) { entities.forEach(e => store.set(e.id, e)); return entities.map(e => e.id); },
    async delete(id: string) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByServerId(serverId: string) { return [...store.values()].find(c => c.serverId === serverId); },
    async deleteByServerId(serverId: string) {
      for (const [id, record] of store.entries()) {
        if (record.serverId === serverId) store.delete(id);
      }
    },
  };
}
