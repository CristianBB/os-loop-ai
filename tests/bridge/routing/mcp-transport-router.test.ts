import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createMcpTransportRouter, type McpTransportRouterDeps } from '@/lib/mcp/routing/mcp-transport-router';
import type { McpTransport } from '@/lib/mcp/connection-manager/mcp-transport-factory';
import type { BridgeMcpAdapter } from '@/lib/bridge/runtime/bridge-mcp-adapter';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { BridgeMcpBrowserCompatibility } from '@/lib/bridge/contracts';
import type { McpServerConfig, UUIDv7, IsoDateString } from '@/types';

function makeConfig(overrides?: Partial<McpServerConfig>): McpServerConfig {
  return {
    id: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    name: 'test-server',
    url: 'http://localhost:3000/mcp',
    transportType: 'streamable-http',
    enabled: true,
    headers: {},
    credentialBindingIds: [],
    reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    createdAt: '2026-03-26T12:00:00.000Z' as IsoDateString,
    updatedAt: '2026-03-26T12:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

function makeMockBrowserTransport(): McpTransport {
  return {
    start: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

function makeMockAdapter(): BridgeMcpAdapter {
  return {
    listServers: vi.fn(),
    createServer: vi.fn(),
    updateServer: vi.fn(),
    deleteServer: vi.fn(),
    connectServer: vi.fn().mockResolvedValue(undefined),
    disconnectServer: vi.fn().mockResolvedValue(undefined),
    getServerCapabilities: vi.fn(),
    callTool: vi.fn(),
  };
}

describe('mcp-transport-router', () => {
  let browserTransportFactory: ReturnType<typeof vi.fn>;
  let adapter: BridgeMcpAdapter;
  let preference: BridgeCapabilityPreference;
  let bridgeAvailable: boolean;
  let serverCompatibility: Map<string, BridgeMcpBrowserCompatibility>;

  function createRouter(overrides?: Partial<McpTransportRouterDeps>) {
    return createMcpTransportRouter({
      browserTransportFactory,
      bridgeMcpAdapter: adapter,
      getBridgeAvailable: () => bridgeAvailable,
      getPreference: () => preference,
      getBridgeServerCompatibility: (serverId) => serverCompatibility.get(serverId) ?? null,
      ...overrides,
    });
  }

  beforeEach(() => {
    browserTransportFactory = vi.fn().mockReturnValue(makeMockBrowserTransport());
    adapter = makeMockAdapter();
    preference = 'auto';
    bridgeAvailable = true;
    serverCompatibility = new Map();
  });

  describe('resolveTransportMode', () => {
    it('uses explicit transportMode from config', () => {
      const router = createRouter();
      const config = makeConfig({ transportMode: 'bridge_proxy' });

      expect(router.resolveTransportMode(config)).toBe('bridge_proxy');
    });

    it('returns browser_direct when preference is prefer_browser', () => {
      preference = 'prefer_browser';
      const router = createRouter();

      expect(router.resolveTransportMode(makeConfig())).toBe('browser_direct');
    });

    it('returns bridge_proxy when preference is prefer_bridge and bridge available', () => {
      preference = 'prefer_bridge';
      const router = createRouter();

      expect(router.resolveTransportMode(makeConfig())).toBe('bridge_proxy');
    });

    it('returns browser_direct when prefer_bridge but bridge unavailable', () => {
      preference = 'prefer_bridge';
      bridgeAvailable = false;
      const router = createRouter();

      expect(router.resolveTransportMode(makeConfig())).toBe('browser_direct');
    });

    it('returns bridge_proxy in auto mode when server is incompatible', () => {
      preference = 'auto';
      const config = makeConfig();
      serverCompatibility.set(config.id, 'incompatible');
      const router = createRouter();

      expect(router.resolveTransportMode(config)).toBe('bridge_proxy');
    });

    it('returns browser_direct in auto mode when server is compatible', () => {
      preference = 'auto';
      const config = makeConfig();
      serverCompatibility.set(config.id, 'compatible');
      const router = createRouter();

      expect(router.resolveTransportMode(config)).toBe('browser_direct');
    });

    it('returns browser_direct in auto mode when server compatibility is unknown', () => {
      preference = 'auto';
      const router = createRouter();

      expect(router.resolveTransportMode(makeConfig())).toBe('browser_direct');
    });
  });

  describe('createTransport', () => {
    it('creates browser transport for browser_direct mode', () => {
      preference = 'prefer_browser';
      const router = createRouter();
      const config = makeConfig();

      const transport = router.createTransport(config, {});

      expect(browserTransportFactory).toHaveBeenCalledWith(config, {});
      expect(transport).toBeDefined();
    });

    it('creates bridge proxy transport for bridge_proxy mode', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      const config = makeConfig();

      const transport = router.createTransport(config, {});

      // Verify it's a bridge proxy by calling start()
      await transport.start();
      expect(adapter.connectServer).toHaveBeenCalledWith(config.id);
    });

    it('falls back to browser transport when bridge adapter is null', () => {
      preference = 'prefer_bridge';
      const router = createRouter({ bridgeMcpAdapter: null });
      const config = makeConfig();

      router.createTransport(config, {});

      expect(browserTransportFactory).toHaveBeenCalled();
    });
  });

  describe('MCP routing to bridge_proxy for incompatible servers', () => {
    it('routes incompatible server through bridge and uses exact endpoint', async () => {
      preference = 'auto';
      const config = makeConfig({ id: 'srv-stdio' as UUIDv7 });
      serverCompatibility.set('srv-stdio', 'incompatible');
      const router = createRouter();

      const transport = router.createTransport(config, { Authorization: 'Bearer xyz' });

      await transport.start();
      expect(adapter.connectServer).toHaveBeenCalledWith('srv-stdio');
      expect(browserTransportFactory).not.toHaveBeenCalled();
    });
  });

  describe('browser fallback when bridge unavailable', () => {
    it('uses browser transport even in prefer_bridge when bridge is down', () => {
      preference = 'prefer_bridge';
      bridgeAvailable = false;
      const router = createRouter();

      router.createTransport(makeConfig(), {});

      expect(browserTransportFactory).toHaveBeenCalled();
    });
  });
});
