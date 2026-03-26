import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createBridgeSessionManager } from '@/lib/bridge/session/bridge-session-manager';
import { BridgeError, BRIDGE_AUTH_HEADER } from '@/lib/bridge/contracts';
import type { BridgeClientInfo } from '@/lib/bridge/contracts';
import { makeBridgeHandshakeResponse, makeBridgeSessionInfo } from '../bridge/bridge-test-helpers';

const clientInfo: BridgeClientInfo = {
  app: 'osloop-web',
  appVersion: '1.0.0',
  origin: 'http://localhost:3000',
  userAgent: 'vitest',
};

describe('Bridge Session Refresh Integration', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('auto-refreshes at 80% of TTL and updates token', async () => {
    const initialExpiry = new Date(Date.now() + 60_000).toISOString(); // 60s TTL
    const refreshedExpiry = new Date(Date.now() + 120_000).toISOString(); // new 120s TTL

    const initialHandshake = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'token-initial',
        expiresAt: initialExpiry,
      }),
    });

    const refreshedHandshake = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'token-refreshed',
        expiresAt: refreshedExpiry,
      }),
    });

    let fetchCallCount = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify(initialHandshake), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/session/refresh')) {
        fetchCallCount++;
        return new Response(JSON.stringify(refreshedHandshake), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const session = createBridgeSessionManager({
      port: 46321,
      generateNonce: () => 'nonce',
      getClientInfo: () => clientInfo,
    });

    await session.handshake();
    expect(session.getToken()).toBe('token-initial');

    // Advance to 80% of the 60s TTL = 48s
    await vi.advanceTimersByTimeAsync(49_000);

    expect(fetchCallCount).toBe(1);
    expect(session.getToken()).toBe('token-refreshed');
    expect(session.getState()).toBe('active');

    session.dispose();
  });

  it('transitions to expired on 401 refresh response', async () => {
    const initialExpiry = new Date(Date.now() + 60_000).toISOString();

    const initialHandshake = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'token-a',
        expiresAt: initialExpiry,
      }),
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify(initialHandshake), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/session/refresh')) {
        return new Response(JSON.stringify({ error: 'unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const stateChanges: string[] = [];
    const session = createBridgeSessionManager({
      port: 46321,
      generateNonce: () => 'nonce',
      getClientInfo: () => clientInfo,
      onStateChange: (state) => stateChanges.push(state),
    });

    await session.handshake();

    // Advance past 80% of TTL
    await vi.advanceTimersByTimeAsync(49_000);

    expect(session.getState()).toBe('expired');
    expect(stateChanges).toContain('expired');

    session.dispose();
  });

  it('transitions to error on 500 refresh response', async () => {
    const initialExpiry = new Date(Date.now() + 60_000).toISOString();

    const initialHandshake = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'token-b',
        expiresAt: initialExpiry,
      }),
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify(initialHandshake), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/session/refresh')) {
        return new Response(JSON.stringify({ error: 'server error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const session = createBridgeSessionManager({
      port: 46321,
      generateNonce: () => 'nonce',
      getClientInfo: () => clientInfo,
    });

    await session.handshake();

    // Advance past 80% of TTL
    await vi.advanceTimersByTimeAsync(49_000);

    expect(session.getState()).toBe('error');

    session.dispose();
  });

  it('dispose cancels pending refresh timer', async () => {
    const initialExpiry = new Date(Date.now() + 60_000).toISOString();

    const initialHandshake = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'token-c',
        expiresAt: initialExpiry,
      }),
    });

    let refreshCalled = false;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify(initialHandshake), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/v1/session/refresh')) {
        refreshCalled = true;
        return new Response(JSON.stringify(initialHandshake), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const session = createBridgeSessionManager({
      port: 46321,
      generateNonce: () => 'nonce',
      getClientInfo: () => clientInfo,
    });

    await session.handshake();
    session.dispose();

    // Advance past when refresh would have fired
    await vi.advanceTimersByTimeAsync(120_000);

    expect(refreshCalled).toBe(false);
    expect(session.getState()).toBe('idle');
  });

  it('immediately transitions to expired when TTL is already past', async () => {
    const pastExpiry = new Date(Date.now() - 1000).toISOString();

    const handshakeResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'token-expired',
        expiresAt: pastExpiry,
      }),
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/v1/session/handshake')) {
        return new Response(JSON.stringify(handshakeResp), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new TypeError('Failed to fetch');
    }) as typeof globalThis.fetch;

    const stateChanges: string[] = [];
    const session = createBridgeSessionManager({
      port: 46321,
      generateNonce: () => 'nonce',
      getClientInfo: () => clientInfo,
      onStateChange: (state) => stateChanges.push(state),
    });

    await session.handshake();

    // The state should transition to expired since TTL is already past
    expect(stateChanges).toContain('expired');

    session.dispose();
  });
});
