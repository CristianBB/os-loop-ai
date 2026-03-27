import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createBridgeSessionManager,
  type BridgeSessionState,
} from '@/lib/bridge/session/bridge-session-manager';
import { BRIDGE_ROUTES, BRIDGE_AUTH_HEADER } from '@/lib/bridge/contracts';
import type { BridgeClientInfo } from '@/lib/bridge/contracts';
import { makeBridgeHandshakeResponse, makeBridgeSessionInfo } from '../bridge-test-helpers';

describe('BridgeSessionManager', () => {
  const originalFetch = globalThis.fetch;
  let stateHistory: BridgeSessionState[];
  const clientInfo: BridgeClientInfo = {
    app: 'osloop-web',
    appVersion: '1.0.0',
    origin: 'http://localhost:3000',
    userAgent: 'test-agent',
  };

  function makeDeps(port = 47832) {
    stateHistory = [];
    return {
      port,
      generateNonce: () => 'test-nonce-123',
      getClientInfo: () => clientInfo,
      onStateChange: (s: BridgeSessionState) => stateHistory.push(s),
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('getToken returns null before handshake', () => {
    const mgr = createBridgeSessionManager(makeDeps());
    expect(mgr.getToken()).toBeNull();
    expect(mgr.getState()).toBe('idle');
  });

  it('successful handshake stores token and transitions to active', async () => {
    const response = makeBridgeHandshakeResponse();

    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify(response), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    const result = await mgr.handshake();

    expect(result.session.token).toBe(response.session.token);
    expect(mgr.getToken()).toBe(response.session.token);
    expect(mgr.getState()).toBe('active');
    expect(stateHistory).toEqual(['handshaking', 'active']);
  });

  it('handshake sends correct request body', async () => {
    const response = makeBridgeHandshakeResponse();
    let capturedBody: string | undefined;
    let capturedUrl: string | undefined;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = typeof input === 'string' ? input : input.toString();
      capturedBody = init?.body as string;
      return new Response(JSON.stringify(response), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    await mgr.handshake();

    expect(capturedUrl).toBe(`http://127.0.0.1:47832${BRIDGE_ROUTES.SESSION_HANDSHAKE.path}`);
    const parsed = JSON.parse(capturedBody!);
    expect(parsed.nonce).toBe('test-nonce-123');
    expect(parsed.client.app).toBe('osloop-web');
  });

  it('refresh uses the exact configured port URL without fallback scanning', async () => {
    const handshakeResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({ expiresAt: new Date(Date.now() + 10_000).toISOString() }),
    });
    const refreshResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'refreshed-token',
        expiresAt: new Date(Date.now() + 20_000).toISOString(),
      }),
    });

    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      urls.push(url);

      const body = urls.length === 1 ? handshakeResp : refreshResp;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const mgr = createBridgeSessionManager(makeDeps(49001));
    await mgr.handshake();
    await vi.advanceTimersByTimeAsync(8_100);

    expect(urls).toEqual([
      `http://127.0.0.1:49001${BRIDGE_ROUTES.SESSION_HANDSHAKE.path}`,
      `http://127.0.0.1:49001${BRIDGE_ROUTES.SESSION_REFRESH.path}`,
    ]);
  });

  it('handshake failure transitions to error', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response('Bad Request', { status: 400 });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    await expect(mgr.handshake()).rejects.toThrow();
    expect(mgr.getState()).toBe('error');
    expect(stateHistory).toEqual(['handshaking', 'error']);
  });

  it('network failure during handshake transitions to error', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    const mgr = createBridgeSessionManager(makeDeps());
    await expect(mgr.handshake()).rejects.toThrow('Failed to fetch');
    expect(mgr.getState()).toBe('error');
  });

  it('auto-refresh fires before expiry', async () => {
    // Session expires in 10 seconds
    const expiresAt = new Date(Date.now() + 10_000).toISOString();
    const handshakeResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({ expiresAt }),
    });
    const refreshResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({
        token: 'refreshed-token',
        expiresAt: new Date(Date.now() + 20_000).toISOString(),
      }),
    });

    let callCount = 0;
    globalThis.fetch = vi.fn(async () => {
      callCount++;
      const body = callCount === 1 ? handshakeResp : refreshResp;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    await mgr.handshake();
    expect(mgr.getToken()).toBe(handshakeResp.session.token);

    // Advance time to trigger refresh (80% of 10s = 8s)
    await vi.advanceTimersByTimeAsync(8_100);

    expect(callCount).toBe(2);
    expect(mgr.getToken()).toBe('refreshed-token');
    expect(mgr.getState()).toBe('active');
  });

  it('refresh failure transitions to error', async () => {
    const expiresAt = new Date(Date.now() + 5_000).toISOString();
    const handshakeResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({ expiresAt }),
    });

    let callCount = 0;
    globalThis.fetch = vi.fn(async () => {
      callCount++;
      if (callCount === 1) {
        return new Response(JSON.stringify(handshakeResp), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Internal Server Error', { status: 500 });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    await mgr.handshake();

    // Advance time to trigger refresh (80% of 5s = 4s)
    await vi.advanceTimersByTimeAsync(4_100);

    expect(mgr.getState()).toBe('error');
  });

  it('401 during refresh transitions to expired', async () => {
    const expiresAt = new Date(Date.now() + 5_000).toISOString();
    const handshakeResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({ expiresAt }),
    });

    let callCount = 0;
    globalThis.fetch = vi.fn(async () => {
      callCount++;
      if (callCount === 1) {
        return new Response(JSON.stringify(handshakeResp), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Unauthorized', { status: 401 });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    await mgr.handshake();

    await vi.advanceTimersByTimeAsync(4_100);

    expect(mgr.getState()).toBe('expired');
  });

  it('dispose cancels refresh timer and resets state', async () => {
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    const handshakeResp = makeBridgeHandshakeResponse({
      session: makeBridgeSessionInfo({ expiresAt }),
    });

    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify(handshakeResp), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    await mgr.handshake();
    expect(mgr.getToken()).not.toBeNull();

    mgr.dispose();
    expect(mgr.getToken()).toBeNull();
    expect(mgr.getState()).toBe('idle');

    // Advance time — no refresh should fire
    await vi.advanceTimersByTimeAsync(60_000);
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });

  it('getSessionInfo returns session after handshake', async () => {
    const response = makeBridgeHandshakeResponse();

    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify(response), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const mgr = createBridgeSessionManager(makeDeps());
    expect(mgr.getSessionInfo()).toBeNull();

    await mgr.handshake();
    const info = mgr.getSessionInfo();
    expect(info).not.toBeNull();
    expect(info!.token).toBe(response.session.token);
    expect(info!.wsUrl).toContain('/ws/v1/events');
  });
});
