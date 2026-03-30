import { describe, it, expect, vi, afterEach } from 'vitest';
import { createBridgeRuntime } from '@/lib/bridge/runtime/bridge-runtime';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import { makeBridgeHealthResponse, makeBridgeHandshakeResponse } from '../bridge-test-helpers';

describe('BridgeRuntime', () => {
  const originalFetch = globalThis.fetch;
  let idCounter = 0;

  function makeDeps() {
    return {
      runtimeEventBus: {
        subscribe: vi.fn(() => () => {}),
        subscribeAll: vi.fn(() => () => {}),
        emit: vi.fn(),
      } as RuntimeEventBus,
      idGen: () => `id-${++idCounter}` as UUIDv7,
      tsGen: () => '2026-03-26T12:00:00.000Z' as IsoDateString,
      getClientInfo: () => ({
        app: 'osloop-web' as const,
        appVersion: '1.0.0',
        origin: 'http://localhost:3000',
        userAgent: 'test-agent',
      }),
      generateNonce: () => 'nonce-123',
    };
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    idCounter = 0;
  });

  it('initialize resolves successfully when no bridge found', async () => {
    // All fetch calls fail — no bridge
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const runtime = createBridgeRuntime(makeDeps());
    await runtime.initialize({ timeoutMs: 100 });

    expect(runtime.isAvailable()).toBe(false);
    expect(runtime.getClient()).toBeNull();
  });

  it('initialize treats protocol-mismatched bridge as unavailable', async () => {
    const health = makeBridgeHealthResponse({ protocolVersion: 'osloop.bridge.v0' });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/health')) {
        return new Response(JSON.stringify(health), { status: 200 });
      }
      throw new TypeError('Failed to fetch');
    });

    const runtime = createBridgeRuntime(makeDeps());
    await runtime.initialize();

    expect(runtime.isAvailable()).toBe(false);
    expect(runtime.getClient()).toBeNull();
  });

  it('initialize completes full lifecycle when bridge available', async () => {
    const health = makeBridgeHealthResponse();
    const handshake = makeBridgeHandshakeResponse();

    // Stub WebSocket
    vi.stubGlobal('WebSocket', class {
      url: string;
      onopen: (() => void) | null = null;
      onmessage: (() => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(url: string) { this.url = url; }
      close() {}
    });

    let callCount = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      callCount++;
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/health')) {
        return new Response(JSON.stringify(health), { status: 200 });
      }
      if (url.includes('/handshake')) {
        return new Response(JSON.stringify(handshake), { status: 200 });
      }
      throw new TypeError('Failed to fetch');
    });

    const runtime = createBridgeRuntime(makeDeps());
    await runtime.initialize();

    expect(runtime.isAvailable()).toBe(true);
    expect(runtime.getClient()).not.toBeNull();
  });

  it('shutdown tears down all resources', async () => {
    const health = makeBridgeHealthResponse();
    const handshake = makeBridgeHandshakeResponse();

    vi.stubGlobal('WebSocket', class {
      url: string;
      onopen: (() => void) | null = null;
      onmessage: (() => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(url: string) { this.url = url; }
      close() {}
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/health')) {
        return new Response(JSON.stringify(health), { status: 200 });
      }
      if (url.includes('/handshake')) {
        return new Response(JSON.stringify(handshake), { status: 200 });
      }
      throw new TypeError('Failed to fetch');
    });

    const runtime = createBridgeRuntime(makeDeps());
    await runtime.initialize();
    expect(runtime.isAvailable()).toBe(true);

    await runtime.shutdown();
    expect(runtime.isAvailable()).toBe(false);
    expect(runtime.getClient()).toBeNull();
  });
});
