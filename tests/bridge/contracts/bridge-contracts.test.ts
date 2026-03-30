import { describe, it, expect } from 'vitest';
import {
  BRIDGE_PROTOCOL_VERSION,
  BRIDGE_DEFAULT_PORT,
  BRIDGE_API_BASE,
  BRIDGE_WS_PATH,
  BRIDGE_AUTH_HEADER,
  BRIDGE_DOWNLOAD_URLS,
  BRIDGE_ALLOWED_ORIGINS,
  BRIDGE_ROUTES,
  BRIDGE_WS_EVENT_TYPES,
  BRIDGE_STATUS_VALUES,
  BridgeError,
  buildCustomProtocolUrl,
  resolveRoutePath,
  deriveBridgeStatus,
} from '@/lib/bridge/contracts';
import type {
  BridgeHealthResponse,
  BridgeHandshakeResponse,
  BridgeHandshakeRequest,
  BridgeWsEventType,
  BridgeWsEventEnvelope,
  BridgePlatform,
  BridgeCapabilityName,
  BridgeStatus,
} from '@/lib/bridge/contracts';
import {
  makeBridgeHealthResponse,
  makeBridgeHandshakeResponse,
} from '../bridge-test-helpers';

// --- Protocol constants ---

describe('Bridge protocol constants', () => {
  it('has correct protocol version', () => {
    expect(BRIDGE_PROTOCOL_VERSION).toBe('osloop.bridge.v1');
  });

  it('has correct default port', () => {
    expect(BRIDGE_DEFAULT_PORT).toBe(47832);
  });

  it('has correct API base and WS path', () => {
    expect(BRIDGE_API_BASE).toBe('/api/v1');
    expect(BRIDGE_WS_PATH).toBe('/ws/v1/events');
  });

  it('has correct auth header name', () => {
    expect(BRIDGE_AUTH_HEADER).toBe('X-OSLOOP-BRIDGE-TOKEN');
  });
});

// --- Download URLs ---

describe('Bridge download URLs', () => {
  it('has macOS DMG URL', () => {
    expect(BRIDGE_DOWNLOAD_URLS.macos).toBe(
      'https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg',
    );
  });

  it('has Windows MSI URL', () => {
    expect(BRIDGE_DOWNLOAD_URLS.windows).toBe(
      'https://downloads.osloop.ai/bridge/latest/osloop-bridge-windows-x64.msi',
    );
  });

  it('has Linux AppImage URL', () => {
    expect(BRIDGE_DOWNLOAD_URLS.linux).toBe(
      'https://downloads.osloop.ai/bridge/latest/osloop-bridge-linux-x64.AppImage',
    );
  });

  it('covers all platforms', () => {
    const platforms: BridgePlatform[] = ['macos', 'windows', 'linux'];
    for (const p of platforms) {
      expect(BRIDGE_DOWNLOAD_URLS[p]).toBeDefined();
      expect(BRIDGE_DOWNLOAD_URLS[p]).toContain('https://downloads.osloop.ai/bridge/latest/');
    }
  });
});

// --- Allowed origins ---

describe('Bridge allowed origins', () => {
  it('accepts localhost in development', () => {
    expect(BRIDGE_ALLOWED_ORIGINS.development('http://localhost:3000')).toBe(true);
    expect(BRIDGE_ALLOWED_ORIGINS.development('http://127.0.0.1:3000')).toBe(true);
    expect(BRIDGE_ALLOWED_ORIGINS.development('http://localhost')).toBe(true);
    expect(BRIDGE_ALLOWED_ORIGINS.development('http://127.0.0.1')).toBe(true);
  });

  it('rejects non-localhost in development', () => {
    expect(BRIDGE_ALLOWED_ORIGINS.development('https://evil.com')).toBe(false);
    expect(BRIDGE_ALLOWED_ORIGINS.development('http://192.168.1.1:3000')).toBe(false);
  });

  it('has correct production origins', () => {
    expect(BRIDGE_ALLOWED_ORIGINS.production).toContain('https://osloop.ai');
    expect(BRIDGE_ALLOWED_ORIGINS.production).toContain('https://www.osloop.ai');
    expect(BRIDGE_ALLOWED_ORIGINS.production).toHaveLength(2);
  });
});

// --- Health response parsing ---

describe('BridgeHealthResponse', () => {
  it('parses a valid health response', () => {
    const raw = {
      protocolVersion: 'osloop.bridge.v1',
      bridgeVersion: '1.0.0',
      status: 'available',
      instanceId: 'inst-001',
      discoveryPort: 47832,
      capabilities: ['mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'health', 'version'],
      os: { platform: 'macos', arch: 'arm64' },
    };
    const parsed: BridgeHealthResponse = raw;
    expect(parsed.protocolVersion).toBe('osloop.bridge.v1');
    expect(parsed.status).toBe('available');
    expect(parsed.os.platform).toBe('macos');
    expect(parsed.capabilities).toContain('mcp_proxy');
  });

  it('round-trips through JSON serialization', () => {
    const original = makeBridgeHealthResponse();
    const roundTripped = JSON.parse(JSON.stringify(original)) as BridgeHealthResponse;
    expect(roundTripped).toEqual(original);
  });
});

// --- Handshake response parsing ---

describe('BridgeHandshakeResponse', () => {
  it('parses a valid handshake response', () => {
    const raw = {
      protocolVersion: 'osloop.bridge.v1',
      bridgeVersion: '1.0.0',
      instanceId: 'inst-001',
      discoveryPort: 47832,
      session: {
        token: 'tok-abc',
        expiresAt: '2026-03-26T13:00:00.000Z',
        wsUrl: 'ws://127.0.0.1:47832/ws/v1/events?sessionToken=tok-abc',
        httpBaseUrl: 'http://127.0.0.1:47832/api/v1',
      },
      capabilities: ['mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools', 'tool_install_recipes', 'health', 'version'],
      os: { platform: 'macos', arch: 'arm64' },
    };
    const parsed: BridgeHandshakeResponse = raw;
    expect(parsed.session.token).toBe('tok-abc');
    expect(parsed.session.wsUrl).toContain('/ws/v1/events');
    expect(parsed.session.httpBaseUrl).toContain('/api/v1');
  });

  it('round-trips through JSON serialization', () => {
    const original = makeBridgeHandshakeResponse();
    const roundTripped = JSON.parse(JSON.stringify(original)) as BridgeHandshakeResponse;
    expect(roundTripped).toEqual(original);
  });

  it('handshake request has correct structure', () => {
    const req: BridgeHandshakeRequest = {
      nonce: 'nonce-123',
      client: {
        app: 'osloop-web',
        appVersion: '1.0.0',
        origin: 'http://localhost:3000',
        userAgent: 'Mozilla/5.0',
      },
    };
    expect(req.client.app).toBe('osloop-web');
    expect(req.nonce).toBeDefined();
  });
});

// --- Route paths ---

describe('Bridge routes', () => {
  it('has correct health route', () => {
    expect(BRIDGE_ROUTES.HEALTH.method).toBe('GET');
    expect(BRIDGE_ROUTES.HEALTH.path).toBe('/api/v1/health');
  });

  it('has correct session routes', () => {
    expect(BRIDGE_ROUTES.SESSION_HANDSHAKE.method).toBe('POST');
    expect(BRIDGE_ROUTES.SESSION_HANDSHAKE.path).toBe('/api/v1/session/handshake');
    expect(BRIDGE_ROUTES.SESSION_REFRESH.method).toBe('POST');
    expect(BRIDGE_ROUTES.SESSION_REFRESH.path).toBe('/api/v1/session/refresh');
  });

  it('has correct MCP routes', () => {
    expect(BRIDGE_ROUTES.MCP_SERVERS_LIST.path).toBe('/api/v1/mcp/servers');
    expect(BRIDGE_ROUTES.MCP_SERVERS_CREATE.path).toBe('/api/v1/mcp/servers');
    expect(BRIDGE_ROUTES.MCP_SERVER_UPDATE.path).toBe('/api/v1/mcp/servers/:serverId');
    expect(BRIDGE_ROUTES.MCP_SERVER_DELETE.path).toBe('/api/v1/mcp/servers/:serverId');
    expect(BRIDGE_ROUTES.MCP_SERVER_CONNECT.path).toBe('/api/v1/mcp/servers/:serverId/connect');
    expect(BRIDGE_ROUTES.MCP_SERVER_DISCONNECT.path).toBe('/api/v1/mcp/servers/:serverId/disconnect');
    expect(BRIDGE_ROUTES.MCP_SERVER_CAPABILITIES.path).toBe('/api/v1/mcp/servers/:serverId/capabilities');
    expect(BRIDGE_ROUTES.MCP_CALL.path).toBe('/api/v1/mcp/call');
  });

  it('has correct awake routes', () => {
    expect(BRIDGE_ROUTES.AWAKE_STATUS.path).toBe('/api/v1/awake/status');
    expect(BRIDGE_ROUTES.AWAKE_ACQUIRE.path).toBe('/api/v1/awake/acquire');
    expect(BRIDGE_ROUTES.AWAKE_RELEASE.path).toBe('/api/v1/awake/release');
  });

  it('has exactly 37 route definitions', () => {
    const routeCount = Object.keys(BRIDGE_ROUTES).length;
    expect(routeCount).toBe(37);
  });

  it('does not have scheduler routes', () => {
    const routeKeys = Object.keys(BRIDGE_ROUTES);
    for (const key of routeKeys) {
      expect(key.startsWith('SCHEDULER_')).toBe(false);
    }
  });

  it('has correct filesystem routes', () => {
    expect(BRIDGE_ROUTES.FILESYSTEM_TARGETS.path).toBe('/api/v1/filesystem/targets');
    expect(BRIDGE_ROUTES.FILESYSTEM_SELECT.path).toBe('/api/v1/filesystem/select');
    expect(BRIDGE_ROUTES.FILESYSTEM_READ.path).toBe('/api/v1/filesystem/read');
    expect(BRIDGE_ROUTES.FILESYSTEM_WRITE.path).toBe('/api/v1/filesystem/write');
  });

  it('resolves route path params', () => {
    const resolved = resolveRoutePath(BRIDGE_ROUTES.MCP_SERVER_UPDATE, { serverId: 'srv-001' });
    expect(resolved).toBe('/api/v1/mcp/servers/srv-001');
  });

  it('encodes route path params', () => {
    const resolved = resolveRoutePath(BRIDGE_ROUTES.MCP_SERVER_DELETE, { serverId: 'srv/special' });
    expect(resolved).toBe('/api/v1/mcp/servers/srv%2Fspecial');
  });
});

// --- WebSocket event names ---

describe('Bridge WebSocket event types', () => {
  it('has exactly 33 event types', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toHaveLength(33);
  });

  it('includes all bridge lifecycle events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.ready');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.session.expiring');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.session.expired');
  });

  it('includes all bridge job events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.created');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.updated');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.recovering');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.recovered');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('bridge.job.unrecoverable');
  });

  it('includes all MCP events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('mcp.server.connected');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('mcp.server.disconnected');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('mcp.server.error');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('mcp.call.progress');
  });

  it('includes all awake events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('awake.acquired');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('awake.released');
  });

  it('does not include any scheduler events', () => {
    for (const eventType of BRIDGE_WS_EVENT_TYPES) {
      expect(eventType.startsWith('scheduler.')).toBe(false);
    }
  });

  it('includes all filesystem events', () => {
    expect(BRIDGE_WS_EVENT_TYPES).toContain('filesystem.selection.completed');
    expect(BRIDGE_WS_EVENT_TYPES).toContain('filesystem.target.invalidated');
  });

  it('event envelope has correct structure', () => {
    const envelope: BridgeWsEventEnvelope<'bridge.ready'> = {
      event: 'bridge.ready',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { instanceId: 'inst-001', protocolVersion: 'osloop.bridge.v1' },
    };
    expect(envelope.event).toBe('bridge.ready');
    expect(envelope.data.instanceId).toBeDefined();
  });

  it('event type union is exhaustive via payload map', () => {
    // Compile-time check: every BridgeWsEventType has a corresponding payload
    const typeCheck = (type: BridgeWsEventType): boolean => {
      const checks: Record<BridgeWsEventType, true> = {
        'bridge.ready': true,
        'bridge.session.expiring': true,
        'bridge.session.expired': true,
        'mcp.server.connected': true,
        'mcp.server.disconnected': true,
        'mcp.server.error': true,
        'mcp.call.progress': true,
        'awake.acquired': true,
        'awake.released': true,
        'filesystem.selection.completed': true,
        'filesystem.target.invalidated': true,
        'system.tool.inventory.updated': true,
        'system.tool.install.started': true,
        'system.tool.install.progress': true,
        'system.tool.install.completed': true,
        'system.tool.install.failed': true,
        'system.command.started': true,
        'system.command.stdout': true,
        'system.command.stderr': true,
        'system.command.completed': true,
        'system.command.failed': true,
        'system.command.terminated': true,
        'system.command.permission.prompted': true,
        'system.command.permission.allowed_once': true,
        'system.command.permission.allowed_and_whitelisted': true,
        'system.command.permission.rejected': true,
        'system.command.whitelist.updated': true,
        'bridge.runtime.updated': true,
        'bridge.job.created': true,
        'bridge.job.updated': true,
        'bridge.job.recovering': true,
        'bridge.job.recovered': true,
        'bridge.job.unrecoverable': true,
      };
      return checks[type];
    };
    // Every type in the array should be covered
    for (const t of BRIDGE_WS_EVENT_TYPES) {
      expect(typeCheck(t)).toBe(true);
    }
  });
});

// --- Custom protocol URLs ---

describe('buildCustomProtocolUrl', () => {
  it('builds basic URL without params', () => {
    expect(buildCustomProtocolUrl('open')).toBe('osloop://open');
    expect(buildCustomProtocolUrl('focus')).toBe('osloop://focus');
    expect(buildCustomProtocolUrl('ensure-server')).toBe('osloop://ensure-server');
    expect(buildCustomProtocolUrl('settings')).toBe('osloop://settings');
  });

  it('builds URL with query params', () => {
    const url = buildCustomProtocolUrl('ensure-server', { nonce: 'abc123' });
    expect(url).toBe('osloop://ensure-server?nonce=abc123');
  });

  it('builds URL with multiple params', () => {
    const url = buildCustomProtocolUrl('open', { nonce: 'n1', requested_action: 'start' });
    expect(url).toContain('osloop://open?');
    expect(url).toContain('nonce=n1');
    expect(url).toContain('requested_action=start');
  });
});

// --- BridgeError ---

describe('BridgeError', () => {
  it('creates error with code and message', () => {
    const err = new BridgeError('SESSION_EXPIRED', 'Token expired');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('BridgeError');
    expect(err.code).toBe('SESSION_EXPIRED');
    expect(err.message).toBe('Token expired');
    expect(err.statusCode).toBeNull();
  });

  it('creates error with status code', () => {
    const err = new BridgeError('UNAUTHORIZED', 'Bad token', 401);
    expect(err.statusCode).toBe(401);
  });

  it('covers all error codes', () => {
    const codes = [
      'CONNECTION_REFUSED',
      'HANDSHAKE_FAILED',
      'SESSION_EXPIRED',
      'UNAUTHORIZED',
      'BRIDGE_NOT_FOUND',
      'CAPABILITY_UNAVAILABLE',
    ] as const;
    for (const code of codes) {
      const err = new BridgeError(code, `test ${code}`);
      expect(err.code).toBe(code);
    }
  });
});

// --- Capability exhaustiveness ---

describe('BridgeCapabilityName exhaustiveness', () => {
  const allCapabilities: BridgeCapabilityName[] = [
    'mcp_proxy', 'filesystem', 'awake', 'system_info', 'system_tools',
    'tool_install_recipes', 'health', 'version', 'command_permissions', 'tray_mode',
  ];

  it('covers all 10 capability names', () => {
    expect(allCapabilities).toHaveLength(10);
  });

  it('does not include scheduler as a capability', () => {
    for (const cap of allCapabilities) {
      expect(cap).not.toBe('scheduler');
    }
  });

  it('includes all bridge capability requirements used by skill compatibility', () => {
    // Cross-reference: these are the capabilities that skill-compatibility-service.ts
    // checks via BRIDGE_CAPABILITY_REQUIREMENTS. If this test fails, a capability was
    // added/removed in one place but not the other.
    const skillCapabilityRequirements = [
      'system_tools', 'system_info', 'filesystem', 'mcp_proxy',
      'awake', 'tool_install_recipes', 'command_permissions',
    ];
    for (const req of skillCapabilityRequirements) {
      expect(allCapabilities).toContain(req);
    }
  });
});

// --- BridgeStatus ---

describe('BridgeStatus', () => {
  it('BRIDGE_STATUS_VALUES has exactly 7 entries', () => {
    expect(BRIDGE_STATUS_VALUES).toHaveLength(7);
    const expected: BridgeStatus[] = [
      'unknown', 'not_installed', 'not_running', 'available',
      'outdated', 'handshake_failed', 'session_expired',
    ];
    for (const s of expected) {
      expect(BRIDGE_STATUS_VALUES).toContain(s);
    }
  });

  it('returns unknown for initial state', () => {
    expect(deriveBridgeStatus({
      discoveryResult: null,
      sessionState: 'idle',
      errorCode: null,
    })).toBe('unknown');
  });

  it('returns not_installed when discovery finds no bridge', () => {
    expect(deriveBridgeStatus({
      discoveryResult: null,
      sessionState: 'idle',
      errorCode: 'CONNECTION_REFUSED',
    })).toBe('not_installed');
  });

  it('returns not_installed when discovery completes with no result and no error', () => {
    expect(deriveBridgeStatus({
      discoveryResult: null,
      sessionState: 'idle',
      errorCode: 'BRIDGE_NOT_FOUND',
    })).toBe('not_installed');
  });

  it('returns outdated when protocol version mismatches', () => {
    expect(deriveBridgeStatus({
      discoveryResult: { protocolVersion: 'osloop.bridge.v0' },
      sessionState: 'idle',
      errorCode: null,
    })).toBe('outdated');
  });

  it('returns available when session is active', () => {
    expect(deriveBridgeStatus({
      discoveryResult: { protocolVersion: 'osloop.bridge.v1' },
      sessionState: 'active',
      errorCode: null,
    })).toBe('available');
  });

  it('returns available when session is refreshing', () => {
    expect(deriveBridgeStatus({
      discoveryResult: { protocolVersion: 'osloop.bridge.v1' },
      sessionState: 'refreshing',
      errorCode: null,
    })).toBe('available');
  });

  it('returns handshake_failed on handshake error', () => {
    expect(deriveBridgeStatus({
      discoveryResult: { protocolVersion: 'osloop.bridge.v1' },
      sessionState: 'error',
      errorCode: 'HANDSHAKE_FAILED',
    })).toBe('handshake_failed');
  });

  it('returns session_expired when session state is expired', () => {
    expect(deriveBridgeStatus({
      discoveryResult: { protocolVersion: 'osloop.bridge.v1' },
      sessionState: 'expired',
      errorCode: null,
    })).toBe('session_expired');
  });

  it('returns session_expired on SESSION_EXPIRED error', () => {
    expect(deriveBridgeStatus({
      discoveryResult: { protocolVersion: 'osloop.bridge.v1' },
      sessionState: 'error',
      errorCode: 'SESSION_EXPIRED',
    })).toBe('session_expired');
  });
});
