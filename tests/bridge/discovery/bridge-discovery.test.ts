import { describe, it, expect, vi, afterEach } from 'vitest';
import { checkBridgeHealth } from '@/lib/bridge/discovery/bridge-discovery';
import { BRIDGE_PROTOCOL_VERSION, BRIDGE_DEFAULT_PORT } from '@/lib/bridge/contracts';
import { makeBridgeHealthResponse } from '../bridge-test-helpers';

describe('checkBridgeHealth', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns health check result for a valid port', async () => {
    const health = makeBridgeHealthResponse();
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(health), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await checkBridgeHealth(47832);
    expect(result).not.toBeNull();
    expect(result!.port).toBe(47832);
    expect(result!.health.protocolVersion).toBe(BRIDGE_PROTOCOL_VERSION);
    expect(result!.protocolMatch).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:47832/api/v1/health',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('returns null when fetch throws (connection refused)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const result = await checkBridgeHealth(47832);
    expect(result).toBeNull();
  });

  it('returns null when response is not ok (non-200)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Not Found', { status: 404 })),
    );

    const result = await checkBridgeHealth(47832);
    expect(result).toBeNull();
  });

  it('sets protocolMatch to false when protocol version does not match', async () => {
    const health = makeBridgeHealthResponse({ protocolVersion: 'osloop.bridge.v999' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify(health), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const result = await checkBridgeHealth(47832);
    expect(result).not.toBeNull();
    expect(result!.protocolMatch).toBe(false);
    expect(result!.health.protocolVersion).toBe('osloop.bridge.v999');
  });

  it('returns null when AbortSignal is already aborted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('should not be called');
      }),
    );

    const controller = new AbortController();
    controller.abort();

    const result = await checkBridgeHealth(47832, { signal: controller.signal });
    expect(result).toBeNull();
  });

  it('respects external AbortSignal during fetch', async () => {
    const controller = new AbortController();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        // Simulate abort during fetch
        controller.abort();
        if (init?.signal?.aborted) {
          throw new DOMException('The operation was aborted.', 'AbortError');
        }
        return new Response('', { status: 200 });
      }),
    );

    const result = await checkBridgeHealth(47832, { signal: controller.signal });
    expect(result).toBeNull();
  });

  it('default port is 47832', () => {
    expect(BRIDGE_DEFAULT_PORT).toBe(47832);
  });
});
