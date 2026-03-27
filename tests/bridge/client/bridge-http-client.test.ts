import { describe, it, expect, vi, afterEach } from 'vitest';
import { createBridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import { BRIDGE_AUTH_HEADER, BridgeError } from '@/lib/bridge/contracts';
import { makeBridgeHealthResponse } from '../bridge-test-helpers';

describe('BridgeHttpClient', () => {
  const originalFetch = globalThis.fetch;
  const baseUrl = 'http://127.0.0.1:46321';
  const token = 'test-token-xyz';

  function makeClient(getToken: () => string | null = () => token) {
    return createBridgeHttpClient({ baseUrl, getToken });
  }

  function mockFetchJson(body: unknown, status = 200) {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    });
  }

  function mockFetchStatus(status: number) {
    globalThis.fetch = vi.fn(async () => {
      return new Response(status === 204 ? null : 'Error', { status });
    });
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // --- Health (unauthenticated) ---

  it('getHealth calls correct URL without auth header', async () => {
    const health = makeBridgeHealthResponse();
    mockFetchJson(health);

    const client = makeClient();
    const result = await client.getHealth();

    expect(result.protocolVersion).toBe('osloop.bridge.v1');

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/health');
    expect(init.method).toBe('GET');
    expect(init.headers[BRIDGE_AUTH_HEADER]).toBeUndefined();
  });

  // --- Authenticated routes ---

  it('getInfo includes auth header', async () => {
    mockFetchJson({ protocolVersion: 'osloop.bridge.v1', bridgeVersion: '1.0.0' });

    const client = makeClient();
    await client.getInfo();

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/bridge/info');
    expect(init.headers[BRIDGE_AUTH_HEADER]).toBe(token);
  });

  it('getCapabilities calls correct URL', async () => {
    mockFetchJson({ capabilities: ['mcp_proxy', 'filesystem'] });

    const client = makeClient();
    const result = await client.getCapabilities();

    expect(result.capabilities).toContain('mcp_proxy');
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/capabilities');
  });

  // --- MCP routes ---

  it('listMcpServers calls correct URL', async () => {
    mockFetchJson({ servers: [] });
    const client = makeClient();
    const result = await client.listMcpServers();
    expect(result.servers).toEqual([]);

    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/mcp/servers');
  });

  it('createMcpServer sends POST with body', async () => {
    const server = { id: 'srv-1', displayName: 'Test', transportType: 'stdio' as const, endpoint: '/usr/bin/test', browserCompatibility: 'incompatible' as const };
    mockFetchJson({ ...server, status: 'configured', lastError: null });

    const client = makeClient();
    await client.createMcpServer(server);

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/mcp/servers');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ id: 'srv-1' });
  });

  it('updateMcpServer resolves serverId param', async () => {
    mockFetchJson({ id: 'srv-1', displayName: 'Updated' });

    const client = makeClient();
    await client.updateMcpServer('srv-1', { displayName: 'Updated' });

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/mcp/servers/srv-1');
    expect(init.method).toBe('PATCH');
  });

  it('deleteMcpServer sends DELETE', async () => {
    mockFetchStatus(204);

    const client = makeClient();
    await client.deleteMcpServer('srv-1');

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/mcp/servers/srv-1');
    expect(init.method).toBe('DELETE');
  });

  it('connectMcpServer sends POST to connect endpoint', async () => {
    mockFetchStatus(204);

    const client = makeClient();
    await client.connectMcpServer('srv-1');

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/mcp/servers/srv-1/connect');
    expect(init.method).toBe('POST');
  });

  it('callMcpTool sends correct body', async () => {
    mockFetchJson({ ok: true, result: { answer: 42 } });

    const client = makeClient();
    const result = await client.callMcpTool({
      serverId: 'srv-1',
      toolName: 'calculate',
      args: { x: 1 },
    });

    expect(result).toEqual({ ok: true, result: { answer: 42 } });
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/mcp/call');
    expect(JSON.parse(init.body)).toMatchObject({ serverId: 'srv-1', toolName: 'calculate' });
  });

  // --- Awake routes ---

  it('getAwakeStatus calls correct URL', async () => {
    mockFetchJson({ active: false, mode: null, lockId: null, reason: null });
    const client = makeClient();
    const result = await client.getAwakeStatus();
    expect(result.active).toBe(false);

    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/awake/status');
  });

  it('acquireAwake sends POST with body', async () => {
    mockFetchJson({ active: true, mode: 'prevent-display-sleep', lockId: 'lock-1' });

    const client = makeClient();
    const result = await client.acquireAwake({
      mode: 'prevent-display-sleep',
      reason: 'agent run',
      runId: 'run-1',
    });

    expect(result.active).toBe(true);
    expect(result.lockId).toBe('lock-1');
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/awake/acquire');
  });

  it('releaseAwake sends POST', async () => {
    mockFetchJson({ released: true });

    const client = makeClient();
    const result = await client.releaseAwake({ lockId: 'lock-1' });
    expect(result.released).toBe(true);
  });

  // --- Filesystem routes ---

  it('listFilesystemTargets calls correct URL', async () => {
    mockFetchJson({ targets: [] });
    const client = makeClient();
    const result = await client.listFilesystemTargets();
    expect(result.targets).toEqual([]);

    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/filesystem/targets');
  });

  it('readFilesystem sends POST with body', async () => {
    mockFetchJson({ targetId: 'tgt-1', content: 'hello', encoding: 'utf-8' });

    const client = makeClient();
    const result = await client.readFilesystem({ targetId: 'tgt-1', encoding: 'utf-8' });
    expect(result.content).toBe('hello');

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/filesystem/read');
    expect(init.method).toBe('POST');
  });

  it('writeFilesystem sends POST with body', async () => {
    mockFetchJson({ written: true });

    const client = makeClient();
    const result = await client.writeFilesystem({
      targetId: 'tgt-1',
      content: 'data',
      encoding: 'utf-8',
    });
    expect(result.written).toBe(true);
  });

  // --- Error handling ---

  it('throws SESSION_EXPIRED on 401', async () => {
    mockFetchStatus(401);

    const client = makeClient();
    await expect(client.getInfo()).rejects.toThrow(BridgeError);
    try {
      await client.getInfo();
    } catch (e) {
      expect((e as BridgeError).code).toBe('SESSION_EXPIRED');
      expect((e as BridgeError).statusCode).toBe(401);
    }
  });

  it('throws CONNECTION_REFUSED on network error', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const client = makeClient();
    await expect(client.getHealth()).rejects.toThrow(BridgeError);
    try {
      await client.getHealth();
    } catch (e) {
      expect((e as BridgeError).code).toBe('CONNECTION_REFUSED');
    }
  });

  it('throws on non-2xx responses', async () => {
    mockFetchStatus(500);

    const client = makeClient();
    await expect(client.getInfo()).rejects.toThrow(BridgeError);
  });

  // --- Tool install recipe routes ---

  it('listToolRecipes calls correct URL with auth', async () => {
    mockFetchJson({ recipes: [{ toolId: 'ripgrep', displayName: 'ripgrep' }] });

    const client = makeClient();
    const result = await client.listToolRecipes();

    expect(result.recipes).toHaveLength(1);
    expect(result.recipes[0].toolId).toBe('ripgrep');
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/system/tools/recipes');
    expect(init.method).toBe('GET');
    expect(init.headers[BRIDGE_AUTH_HEADER]).toBe(token);
  });

  it('resolveToolRecipe sends POST with body', async () => {
    const successResponse = {
      resolved: true,
      recipe: {
        toolId: 'ripgrep',
        displayName: 'ripgrep',
        installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
        requestedVersion: null,
        verify: { command: 'rg', args: ['--version'] },
      },
    };
    mockFetchJson(successResponse);

    const client = makeClient();
    const result = await client.resolveToolRecipe({
      toolId: 'ripgrep',
      platform: 'macos',
      architecture: 'arm64',
      availablePackageManagers: ['brew'],
      requestedVersion: null,
    });

    expect(result.resolved).toBe(true);
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:46321/api/v1/system/tools/recipes/resolve');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ toolId: 'ripgrep', platform: 'macos' });
  });
});
