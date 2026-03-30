import { describe, it, expect, beforeEach } from 'vitest';
import {
  createMcpRegistry,
  DuplicateMcpServerUrlError,
} from '@/lib/mcp/registry/mcp-registry';
import {
  makeMcpId,
  makeTimestamp,
  resetMcpIdCounter,
  makeInMemoryMcpServerConfigRepo,
  makeInMemoryMcpCapabilityCacheRepo,
  makeMcpCapabilityCacheRecord,
} from '../mcp-test-helpers';
import type { McpRegistry } from '@/lib/mcp/registry/mcp-registry';

describe('McpRegistry', () => {
  let registry: McpRegistry;
  let serverConfigRepo: ReturnType<typeof makeInMemoryMcpServerConfigRepo>;
  let capabilityCacheRepo: ReturnType<typeof makeInMemoryMcpCapabilityCacheRepo>;

  beforeEach(() => {
    resetMcpIdCounter();
    serverConfigRepo = makeInMemoryMcpServerConfigRepo();
    capabilityCacheRepo = makeInMemoryMcpCapabilityCacheRepo();
    registry = createMcpRegistry({
      serverConfigRepo,
      capabilityCacheRepo,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });
  });

  it('registers a server and returns the config with generated id', async () => {
    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    expect(config.id).toBeDefined();
    expect(config.name).toBe('github');
    expect(config.createdAt).toBe(makeTimestamp());
  });

  it('getServer returns config by ID', async () => {
    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const fetched = await registry.getServer(config.id);
    expect(fetched).toBeDefined();
    expect(fetched!.name).toBe('github');
  });

  it('getServer returns undefined for unknown ID', async () => {
    const result = await registry.getServer(makeMcpId());
    expect(result).toBeUndefined();
  });

  it('getServerByName returns config by name', async () => {
    await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const found = await registry.getServerByName('github');
    expect(found).toBeDefined();
    expect(found!.name).toBe('github');
  });

  it('listServers returns all registered servers', async () => {
    await registry.registerServer({
      name: 'server_a',
      url: 'http://localhost:3100/a',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });
    await registry.registerServer({
      name: 'server_b',
      url: 'http://localhost:3100/b',
      transportType: 'sse',
      enabled: false,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const servers = await registry.listServers();
    expect(servers).toHaveLength(2);
    expect(servers.map(s => s.name).sort()).toEqual(['server_a', 'server_b']);
  });

  it('getEnabledServers returns only enabled servers', async () => {
    await registry.registerServer({
      name: 'enabled_one',
      url: 'http://localhost:3100/a',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });
    await registry.registerServer({
      name: 'disabled_one',
      url: 'http://localhost:3100/b',
      transportType: 'sse',
      enabled: false,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const enabled = await registry.getEnabledServers();
    expect(enabled).toHaveLength(1);
    expect(enabled[0].name).toBe('enabled_one');
  });

  it('updateServer modifies config fields', async () => {
    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const updated = await registry.updateServer(config.id, { enabled: false });
    expect(updated.enabled).toBe(false);
    expect(updated.name).toBe('github');
  });

  it('rejects registering a duplicate server URL after normalization', async () => {
    await registry.registerServer({
      name: 'github',
      url: 'https://example.com/mcp/',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await expect(
      registry.registerServer({
        name: 'github-copy',
        url: 'https://EXAMPLE.com/mcp',
        transportType: 'streamable-http',
        enabled: true,
        headers: {},
        credentialBindingIds: [],
        reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
      }),
    ).rejects.toBeInstanceOf(DuplicateMcpServerUrlError);
  });

  it('rejects updating a server to a URL already used by another server', async () => {
    const first = await registry.registerServer({
      name: 'github',
      url: 'https://example.com/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const second = await registry.registerServer({
      name: 'slack',
      url: 'https://slack.example.com/mcp',
      transportType: 'sse',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await expect(
      registry.updateServer(second.id, { url: `${first.url}/` }),
    ).rejects.toBeInstanceOf(DuplicateMcpServerUrlError);
  });

  it('removeServer deletes config and clears capability cache', async () => {
    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    // Add a cache record for this server
    await capabilityCacheRepo.put(makeMcpCapabilityCacheRecord({ serverId: config.id }));

    await registry.removeServer(config.id);

    const fetched = await registry.getServer(config.id);
    expect(fetched).toBeUndefined();

    const cache = await capabilityCacheRepo.getByServerId(config.id);
    expect(cache).toBeUndefined();
  });
});
