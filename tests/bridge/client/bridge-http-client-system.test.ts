import { describe, it, expect, vi, afterEach } from 'vitest';
import { createBridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import { BRIDGE_AUTH_HEADER } from '@/lib/bridge/contracts';
import { makeBridgeSystemInfoResponse, makeBridgeSystemToolEntry } from '../bridge-test-helpers';

describe('BridgeHttpClient system routes', () => {
  const originalFetch = globalThis.fetch;
  const baseUrl = 'http://127.0.0.1:47832';
  const token = 'test-token-xyz';

  function makeClient() {
    return createBridgeHttpClient({ baseUrl, getToken: () => token });
  }

  function mockFetchJson(body: unknown, status = 200) {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    });
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  // --- System Info ---

  it('getSystemInfo calls correct URL with auth', async () => {
    const info = makeBridgeSystemInfoResponse();
    mockFetchJson(info);

    const client = makeClient();
    const result = await client.getSystemInfo();

    expect(result.os.platform).toBe('macos');
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/info');
    expect(init.method).toBe('GET');
    expect(init.headers[BRIDGE_AUTH_HEADER]).toBe(token);
  });

  // --- System Tools ---

  it('listSystemTools calls correct URL', async () => {
    const tools = [makeBridgeSystemToolEntry()];
    mockFetchJson({ tools });

    const client = makeClient();
    const result = await client.listSystemTools();

    expect(result.tools).toHaveLength(1);
    expect(result.tools[0].id).toBe('git');
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/tools');
  });

  it('does not duplicate /api/v1 when the handshake httpBaseUrl already includes it', async () => {
    const tools = [makeBridgeSystemToolEntry()];
    mockFetchJson({ tools });

    const client = createBridgeHttpClient({
      baseUrl: 'http://127.0.0.1:47832/api/v1',
      getToken: () => token,
    });
    await client.listSystemTools();

    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/tools');
  });

  it('locateSystemTools sends POST with body', async () => {
    mockFetchJson({ tools: [makeBridgeSystemToolEntry()] });

    const client = makeClient();
    await client.locateSystemTools({ toolNames: ['git', 'node'] });

    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/tools/locate');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ toolNames: ['git', 'node'] });
  });

  it('installSystemTool sends POST with body', async () => {
    mockFetchJson({ accepted: true, runId: 'run-001', decision: { source: 'user_allow_once', message: '' } });

    const client = makeClient();
    const result = await client.installSystemTool({
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      requestedVersion: null,
      reason: 'search tool',
      requestId: 'req-001',
      timeoutMs: 300000,
    });

    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.runId).toBe('run-001');
    }
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/tools/install');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ toolId: 'ripgrep' });
  });

  // --- System Commands ---

  it('executeSystemCommand sends POST with body', async () => {
    mockFetchJson({ accepted: true, runId: 'run-002', decision: { source: 'whitelist', message: '' } });

    const client = makeClient();
    const result = await client.executeSystemCommand({
      command: 'echo',
      args: ['hello'],
      workingDirectory: null,
      env: {},
      reason: 'test',
      requestId: 'req-002',
      timeoutMs: 300000,
    });

    expect(result.accepted).toBe(true);
    if (result.accepted) {
      expect(result.runId).toBe('run-002');
    }
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/commands/execute');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ command: 'echo' });
  });

  it('listCommandRuns calls correct URL', async () => {
    mockFetchJson({ runs: [] });

    const client = makeClient();
    const result = await client.listCommandRuns();

    expect(result.runs).toEqual([]);
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/commands/runs');
  });

  it('getCommandRun resolves runId param', async () => {
    mockFetchJson({
      runId: 'run-003',
      kind: 'command',
      status: 'completed',
      startedAt: '2026-03-26T12:00:00Z',
      finishedAt: '2026-03-26T12:00:01Z',
      requestId: 'req-003',
      command: { command: 'ls', args: [] },
      exitCode: 0,
      stdout: '',
      stderr: '',
      toolId: null,
    });

    const client = makeClient();
    const result = await client.getCommandRun('run-003');

    expect(result.runId).toBe('run-003');
    expect(result.status).toBe('completed');
    const [url] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/commands/runs/run-003');
  });

  it('terminateCommandRun resolves runId param and sends POST', async () => {
    mockFetchJson({ terminated: true });

    const client = makeClient();
    const result = await client.terminateCommandRun('run-004');

    expect(result.terminated).toBe(true);
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('http://127.0.0.1:47832/api/v1/system/commands/runs/run-004/terminate');
    expect(init.method).toBe('POST');
  });
});
