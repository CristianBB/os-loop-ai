import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { discoverBridge } from '@/lib/bridge/discovery/bridge-discovery';
import { BRIDGE_DISCOVERY_PORTS, BRIDGE_PROTOCOL_VERSION } from '@/lib/bridge/contracts';
import { makeBridgeHealthResponse } from '../bridge-test-helpers';

describe('discoverBridge', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('returns the first healthy port', async () => {
    const health = makeBridgeHealthResponse({ discoveryPort: 46321 });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes(':46321/')) {
        return new Response(JSON.stringify(health), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    });

    const result = await discoverBridge();
    expect(result).not.toBeNull();
    expect(result!.port).toBe(46321);
    expect(result!.health.protocolVersion).toBe(BRIDGE_PROTOCOL_VERSION);
    expect(result!.protocolMatch).toBe(true);
  });

  it('returns null when no port responds', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const result = await discoverBridge({ timeoutMs: 100 });
    expect(result).toBeNull();
  });

  it('returns the responding port when only one responds', async () => {
    const health = makeBridgeHealthResponse({ discoveryPort: 46325 });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes(':46325/')) {
        return new Response(JSON.stringify(health), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    });

    const result = await discoverBridge();
    expect(result).not.toBeNull();
    expect(result!.port).toBe(46325);
  });

  it('returns result with protocolMatch false on version mismatch', async () => {
    const badHealth = makeBridgeHealthResponse();
    const modified = { ...badHealth, protocolVersion: 'osloop.bridge.v999' };

    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify(modified), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await discoverBridge({ timeoutMs: 200 });
    expect(result).not.toBeNull();
    expect(result!.protocolMatch).toBe(false);
    expect(result!.health.protocolVersion).toBe('osloop.bridge.v999');
  });

  it('respects AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await discoverBridge({ signal: controller.signal });
    expect(result).toBeNull();
  });

  it('handles non-200 responses gracefully', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response('Not Found', { status: 404 });
    });

    const result = await discoverBridge({ timeoutMs: 200 });
    expect(result).toBeNull();
  });

  it('handles mixed success and failure across ports', async () => {
    const health = makeBridgeHealthResponse({ discoveryPort: 46328 });
    let callCount = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      callCount++;
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes(':46328/')) {
        return new Response(JSON.stringify(health), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes(':46323/')) {
        return new Response('Internal Server Error', { status: 500 });
      }
      throw new TypeError('Failed to fetch');
    });

    const result = await discoverBridge();
    expect(result).not.toBeNull();
    expect(result!.port).toBe(46328);
    expect(result!.health.status).toBe('available');
  });

  it('probes all 10 discovery ports', async () => {
    const probedPorts = new Set<number>();

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      const match = url.match(/:(\d+)\//);
      if (match) probedPorts.add(Number(match[1]));
      // All fail — small delay to allow all probes to start
      await new Promise((r) => setTimeout(r, 10));
      throw new TypeError('Failed to fetch');
    });

    await discoverBridge({ timeoutMs: 500 });
    // All 10 ports should have been probed
    for (const port of BRIDGE_DISCOVERY_PORTS) {
      expect(probedPorts.has(port)).toBe(true);
    }
  });
});
