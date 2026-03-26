import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createBridgeHttpClient,
  type BridgeHttpClient,
} from '@/lib/bridge/client/bridge-http-client';
import { BridgeError, BRIDGE_AUTH_HEADER } from '@/lib/bridge/contracts';
import type {
  BridgeMcpCallRequest,
  BridgeMcpServerCreateRequest,
  BridgeMcpServerUpdateRequest,
} from '@/lib/bridge/contracts';

const TEST_TOKEN = 'session-token-xyz';
const BASE_URL = 'http://127.0.0.1:46321/api/v1';

describe('Bridge MCP Call Flow Integration', () => {
  let originalFetch: typeof globalThis.fetch;
  let client: BridgeHttpClient;
  let capturedRequests: Array<{ url: string; method: string; headers: Record<string, string>; body: unknown }>;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    capturedRequests = [];

    client = createBridgeHttpClient({
      baseUrl: BASE_URL,
      getToken: () => TEST_TOKEN,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function mockFetchSuccess(responseBody: unknown, status = 200) {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers: Record<string, string> = {};
      if (init?.headers) {
        const h = init.headers as Record<string, string>;
        for (const [k, v] of Object.entries(h)) headers[k] = v;
      }
      capturedRequests.push({
        url,
        method: init?.method ?? 'GET',
        headers,
        body: init?.body ? JSON.parse(init.body as string) : undefined,
      });
      if (status === 204) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify(responseBody), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof globalThis.fetch;
  }

  it('calls MCP tool with correct URL, method, auth header, and body', async () => {
    const callResponse = {
      result: { content: [{ type: 'text', text: 'hello' }] },
    };
    mockFetchSuccess(callResponse);

    const req: BridgeMcpCallRequest = {
      serverId: 'server-1',
      toolName: 'greet',
      arguments: { name: 'Alice' },
    };

    const result = await client.callMcpTool(req);

    expect(capturedRequests).toHaveLength(1);
    const captured = capturedRequests[0];
    expect(captured.url).toBe(`${BASE_URL}/api/v1/mcp/call`);
    expect(captured.method).toBe('POST');
    expect(captured.headers[BRIDGE_AUTH_HEADER]).toBe(TEST_TOKEN);
    expect(captured.body).toEqual(req);
    expect(result).toEqual(callResponse);
  });

  it('lists MCP servers with GET and auth header', async () => {
    const listResponse = { servers: [{ id: 's1', displayName: 'Test' }] };
    mockFetchSuccess(listResponse);

    const result = await client.listMcpServers();

    expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/mcp/servers`);
    expect(capturedRequests[0].method).toBe('GET');
    expect(capturedRequests[0].headers[BRIDGE_AUTH_HEADER]).toBe(TEST_TOKEN);
    expect(result).toEqual(listResponse);
  });

  it('creates MCP server with POST', async () => {
    const server = { id: 's2', displayName: 'New Server' };
    mockFetchSuccess(server);

    const req: BridgeMcpServerCreateRequest = {
      displayName: 'New Server',
      transport: { type: 'stdio', command: 'npx', args: ['server'] },
    };

    await client.createMcpServer(req);

    expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/mcp/servers`);
    expect(capturedRequests[0].method).toBe('POST');
    expect(capturedRequests[0].body).toEqual(req);
  });

  it('updates MCP server with PATCH and :serverId substitution', async () => {
    const server = { id: 's3', displayName: 'Updated' };
    mockFetchSuccess(server);

    const req: BridgeMcpServerUpdateRequest = { displayName: 'Updated' };
    await client.updateMcpServer('s3', req);

    expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/mcp/servers/s3`);
    expect(capturedRequests[0].method).toBe('PATCH');
  });

  it('deletes MCP server with DELETE and :serverId substitution', async () => {
    mockFetchSuccess(null, 204);

    await client.deleteMcpServer('s4');

    expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/mcp/servers/s4`);
    expect(capturedRequests[0].method).toBe('DELETE');
  });

  it('connects and disconnects MCP server', async () => {
    mockFetchSuccess(null, 204);
    await client.connectMcpServer('s5');
    expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/mcp/servers/s5/connect`);
    expect(capturedRequests[0].method).toBe('POST');

    capturedRequests = [];
    mockFetchSuccess(null, 204);
    await client.disconnectMcpServer('s5');
    expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/mcp/servers/s5/disconnect`);
    expect(capturedRequests[0].method).toBe('POST');
  });

  it('gets MCP server capabilities', async () => {
    const caps = { tools: ['greet'], resources: [], prompts: [] };
    mockFetchSuccess(caps);

    const result = await client.getMcpServerCapabilities('s6');
    expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/mcp/servers/s6/capabilities`);
    expect(capturedRequests[0].method).toBe('GET');
    expect(result).toEqual(caps);
  });

  it('throws SESSION_EXPIRED on 401 during MCP call', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof globalThis.fetch;

    const req: BridgeMcpCallRequest = {
      serverId: 'server-1',
      toolName: 'greet',
      arguments: {},
    };

    await expect(client.callMcpTool(req)).rejects.toThrow(BridgeError);
    try {
      await client.callMcpTool(req);
    } catch (e) {
      expect((e as BridgeError).code).toBe('SESSION_EXPIRED');
    }
  });

  it('throws CONNECTION_REFUSED on network error', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const req: BridgeMcpCallRequest = {
      serverId: 'server-1',
      toolName: 'greet',
      arguments: {},
    };

    await expect(client.callMcpTool(req)).rejects.toThrow(BridgeError);
    try {
      await client.callMcpTool(req);
    } catch (e) {
      expect((e as BridgeError).code).toBe('CONNECTION_REFUSED');
    }
  });
});
