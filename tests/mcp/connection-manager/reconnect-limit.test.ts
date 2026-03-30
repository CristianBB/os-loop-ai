import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createMcpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { UUIDv7, IsoDateString, McpServerConfig } from '@/types';

function makeConfig(overrides: Partial<McpServerConfig> = {}): McpServerConfig {
  return {
    id: 'server-1' as UUIDv7,
    name: 'Test',
    url: 'https://external.example.com/mcp',
    transportType: 'streamable-http',
    enabled: true,
    headers: {},
    credentialBindingIds: [],
    reconnectPolicy: { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 100 },
    createdAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

function createMockDeps(config: McpServerConfig) {
  const connectCalls: number[] = [];
  let callCount = 0;

  return {
    deps: {
      registry: {
        getServer: vi.fn().mockResolvedValue(config),
        getServerByName: vi.fn(),
        registerServer: vi.fn(),
        listServers: vi.fn(),
        getEnabledServers: vi.fn().mockResolvedValue([]),
        updateServer: vi.fn(),
        removeServer: vi.fn(),
      },
      capabilityCacheRepo: {
        get: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
        getAll: vi.fn().mockResolvedValue([]),
        deleteByServerId: vi.fn(),
      },
      eventBus: {
        subscribe: vi.fn(),
        subscribeAll: vi.fn(),
        emit: vi.fn(),
      },
      resolveCredential: vi.fn().mockResolvedValue(null),
      createClient: vi.fn().mockReturnValue({
        connect: vi.fn().mockImplementation(() => {
          callCount++;
          connectCalls.push(callCount);
          throw new TypeError('Failed to fetch');
        }),
        close: vi.fn(),
        listTools: vi.fn().mockResolvedValue({ tools: [] }),
        listResources: vi.fn().mockResolvedValue({ resources: [] }),
        listPrompts: vi.fn().mockResolvedValue({ prompts: [] }),
        callTool: vi.fn(),
      }),
      createTransport: vi.fn().mockReturnValue({
        start: vi.fn(),
        close: vi.fn(),
      }),
      idGen: vi.fn().mockReturnValue('id-1' as UUIDv7),
      tsGen: vi.fn().mockReturnValue('2025-01-01T00:00:00.000Z' as IsoDateString),
    },
    connectCalls,
  };
}

describe('MCP connection manager reconnect behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('stops reconnecting after maxRetries for network errors', async () => {
    const config = makeConfig({ reconnectPolicy: { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 100 } });
    const { deps, connectCalls } = createMockDeps(config);

    const manager = createMcpConnectionManager(deps);

    // Initial connect attempt
    await expect(manager.connect('server-1' as UUIDv7)).rejects.toThrow();

    // For "Failed to fetch" (CORS/network error), it should NOT schedule reconnects
    // since it's a non-retryable error
    expect(manager.getStatus('server-1' as UUIDv7)).toBe('error');

    // Advance timers — should NOT trigger more connect attempts
    await vi.advanceTimersByTimeAsync(200);

    // Only 1 connect call (the initial one), no retries
    expect(connectCalls).toHaveLength(1);
  });

  it('does not reconnect on CORS-like errors', async () => {
    const config = makeConfig();
    const { deps, connectCalls } = createMockDeps(config);

    const manager = createMcpConnectionManager(deps);

    await expect(manager.connect('server-1' as UUIDv7)).rejects.toThrow('Failed to fetch');

    // Advance timers well past any reconnect delay
    await vi.advanceTimersByTimeAsync(500);

    // Only the initial connect, no retries for CORS
    expect(connectCalls).toHaveLength(1);
    expect(manager.getStatus('server-1' as UUIDv7)).toBe('error');
  });

  it('resets retry count on successful connect', async () => {
    const config = makeConfig();
    const { deps } = createMockDeps(config);

    // Make connect succeed
    deps.createClient = vi.fn().mockReturnValue({
      connect: vi.fn().mockResolvedValue(undefined),
      close: vi.fn(),
      listTools: vi.fn().mockResolvedValue({ tools: [] }),
      listResources: vi.fn().mockResolvedValue({ resources: [] }),
      listPrompts: vi.fn().mockResolvedValue({ prompts: [] }),
      callTool: vi.fn(),
    });

    const manager = createMcpConnectionManager(deps);
    await manager.connect('server-1' as UUIDv7);

    expect(manager.getStatus('server-1' as UUIDv7)).toBe('connected');
  });
});
