import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { checkBridgeHealth } from '@/lib/bridge/discovery/bridge-discovery';
import { createBridgeRuntime } from '@/lib/bridge/runtime/bridge-runtime';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import type { BridgeClientInfo } from '@/lib/bridge/contracts';
import { BRIDGE_DEFAULT_PORT } from '@/lib/bridge/contracts';

let counter = 0;
const idGen = () => `fb-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

const clientInfo: BridgeClientInfo = {
  app: 'osloop-web',
  appVersion: '1.0.0',
  origin: 'http://localhost:3000',
  userAgent: 'vitest',
};

describe('Bridge Browser Fallback Integration', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    counter = 0;
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function makeNoBridgeFetch() {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;
  }

  it('runtime is unavailable and returns null client when no bridge discovered', async () => {
    makeNoBridgeFetch();

    const bus = createRuntimeEventBus({ idGen, tsGen });
    const runtime = createBridgeRuntime({
      runtimeEventBus: bus,
      idGen,
      tsGen,
      getClientInfo: () => clientInfo,
      generateNonce: () => 'nonce',
      port: BRIDGE_DEFAULT_PORT,
    });

    await runtime.initialize({ timeoutMs: 500 });

    expect(runtime.isAvailable()).toBe(false);
    expect(runtime.getClient()).toBeNull();

    await runtime.shutdown();
  });

  it('discovery returns null when no bridge is running', async () => {
    makeNoBridgeFetch();

    const result = await checkBridgeHealth(BRIDGE_DEFAULT_PORT, { timeoutMs: 500 });
    expect(result).toBeNull();
  });

  it('runtime gracefully handles shutdown when never initialized', async () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const runtime = createBridgeRuntime({
      runtimeEventBus: bus,
      idGen,
      tsGen,
      getClientInfo: () => clientInfo,
      generateNonce: () => 'nonce',
      port: BRIDGE_DEFAULT_PORT,
    });

    // Shutdown without initialize should not throw
    await expect(runtime.shutdown()).resolves.toBeUndefined();
    expect(runtime.isAvailable()).toBe(false);
  });

  it('runtime remains unavailable after discovery succeeds but handshake fails', async () => {
    const { makeBridgeHealthResponse } = await import('../bridge/bridge-test-helpers');
    const healthResponse = makeBridgeHealthResponse();

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/health')) {
        return new Response(JSON.stringify(healthResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify({ error: 'bad' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const bus = createRuntimeEventBus({ idGen, tsGen });
    const runtime = createBridgeRuntime({
      runtimeEventBus: bus,
      idGen,
      tsGen,
      getClientInfo: () => clientInfo,
      generateNonce: () => 'nonce',
      port: BRIDGE_DEFAULT_PORT,
    });

    // Handshake failure should propagate as error — runtime stays unavailable
    await expect(runtime.initialize({ timeoutMs: 2000 })).rejects.toThrow();
    expect(runtime.isAvailable()).toBe(false);
    expect(runtime.getClient()).toBeNull();
  });

  it('runtime can be re-initialized after failed first attempt', async () => {
    const { makeBridgeHealthResponse, makeBridgeHandshakeResponse } = await import('../bridge/bridge-test-helpers');

    let attemptCount = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      attemptCount++;
      if (attemptCount === 1) {
        // First attempt: configured port fails
        throw new TypeError('Failed to fetch');
      }
      // Second attempt: bridge available
      if (url.includes('/api/v1/health')) {
        return new Response(JSON.stringify(makeBridgeHealthResponse()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify(makeBridgeHandshakeResponse()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const bus = createRuntimeEventBus({ idGen, tsGen });
    const runtime = createBridgeRuntime({
      runtimeEventBus: bus,
      idGen,
      tsGen,
      getClientInfo: () => clientInfo,
      generateNonce: () => 'nonce',
      port: BRIDGE_DEFAULT_PORT,
    });

    // First attempt fails
    await runtime.initialize({ timeoutMs: 500 });
    expect(runtime.isAvailable()).toBe(false);

    // Second attempt succeeds
    await runtime.initialize({ timeoutMs: 2000 });
    expect(runtime.isAvailable()).toBe(true);
    expect(runtime.getClient()).not.toBeNull();

    await runtime.shutdown();
  });
});
