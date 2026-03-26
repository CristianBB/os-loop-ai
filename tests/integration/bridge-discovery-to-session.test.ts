import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { discoverBridge } from '@/lib/bridge/discovery/bridge-discovery';
import { createBridgeSessionManager } from '@/lib/bridge/session/bridge-session-manager';
import { createBridgeRuntime } from '@/lib/bridge/runtime/bridge-runtime';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { BridgeError, BRIDGE_PROTOCOL_VERSION } from '@/lib/bridge/contracts';
import type { BridgeClientInfo } from '@/lib/bridge/contracts';
import type { UUIDv7, IsoDateString } from '@/types';
import {
  makeBridgeHealthResponse,
  makeBridgeHandshakeResponse,
} from '../bridge/bridge-test-helpers';

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

const clientInfo: BridgeClientInfo = {
  app: 'osloop-web',
  appVersion: '1.0.0',
  origin: 'http://localhost:3000',
  userAgent: 'vitest',
};

describe('Bridge Discovery to Session Integration', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    counter = 0;
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('discovers bridge on first port and establishes active session', async () => {
    const healthResponse = makeBridgeHealthResponse({ discoveryPort: 46321 });
    const handshakeResponse = makeBridgeHandshakeResponse();

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/health')) {
        return new Response(JSON.stringify(healthResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify(handshakeResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    // Step 1: Discovery
    const result = await discoverBridge({ timeoutMs: 2000 });
    expect(result).not.toBeNull();
    expect(result!.port).toBe(46321);
    expect(result!.protocolMatch).toBe(true);
    expect(result!.health.protocolVersion).toBe(BRIDGE_PROTOCOL_VERSION);

    // Step 2: Session handshake
    const session = createBridgeSessionManager({
      port: result!.port,
      generateNonce: () => 'test-nonce',
      getClientInfo: () => clientInfo,
    });

    const hsResult = await session.handshake();
    expect(session.getState()).toBe('active');
    expect(session.getToken()).toBe(hsResult.session.token);
    expect(hsResult.session.wsUrl).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/ws\/v1\/events\?sessionToken=/);
    expect(hsResult.session.httpBaseUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/v1$/);

    session.dispose();
  });

  it('discovers bridge on second port when first port fails', async () => {
    const healthResponse = makeBridgeHealthResponse({ discoveryPort: 46322 });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes(':46321')) {
        throw new TypeError('Failed to fetch');
      }
      if (url.includes(':46322') && url.includes('/api/v1/health')) {
        return new Response(JSON.stringify(healthResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const result = await discoverBridge({ timeoutMs: 2000 });
    expect(result).not.toBeNull();
    expect(result!.port).toBe(46322);
  });

  it('returns null when all ports fail', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const result = await discoverBridge({ timeoutMs: 1000 });
    expect(result).toBeNull();
  });

  it('reports protocol mismatch without failing', async () => {
    const healthResponse = makeBridgeHealthResponse({
      protocolVersion: 'osloop.bridge.v0',
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/health')) {
        return new Response(JSON.stringify(healthResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const result = await discoverBridge({ timeoutMs: 2000 });
    expect(result).not.toBeNull();
    expect(result!.protocolMatch).toBe(false);
  });

  it('runtime isAvailable returns false when protocol mismatches', async () => {
    const healthResponse = makeBridgeHealthResponse({
      protocolVersion: 'osloop.bridge.v0',
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/health')) {
        return new Response(JSON.stringify(healthResponse), {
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
      generateNonce: () => 'test-nonce',
    });

    await runtime.initialize({ timeoutMs: 2000 });
    expect(runtime.isAvailable()).toBe(false);
    expect(runtime.getClient()).toBeNull();
  });

  it('throws BridgeError on handshake failure after successful discovery', async () => {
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
        return new Response(JSON.stringify({ error: 'bad request' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const result = await discoverBridge({ timeoutMs: 2000 });
    expect(result).not.toBeNull();

    const session = createBridgeSessionManager({
      port: result!.port,
      generateNonce: () => 'test-nonce',
      getClientInfo: () => clientInfo,
    });

    await expect(session.handshake()).rejects.toThrow(BridgeError);
    expect(session.getState()).toBe('error');
    session.dispose();
  });

  it('respects abort signal during discovery', async () => {
    globalThis.fetch = vi.fn(async () => {
      // Simulate slow response
      await new Promise((resolve) => setTimeout(resolve, 5000));
      return new Response(JSON.stringify(makeBridgeHealthResponse()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof globalThis.fetch;

    const controller = new AbortController();
    controller.abort();

    const result = await discoverBridge({ signal: controller.signal });
    expect(result).toBeNull();
  });
});
