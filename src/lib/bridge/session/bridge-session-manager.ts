/**
 * Bridge session management — handshake, token lifecycle, auto-refresh.
 */

import {
  BRIDGE_ROUTES,
  BRIDGE_AUTH_HEADER,
  BridgeError,
} from '../contracts';
import type {
  BridgeClientInfo,
  BridgeHandshakeRequest,
  BridgeHandshakeResponse,
  BridgeSessionInfo,
  BridgeSessionRefreshRequest,
  BridgeSessionRefreshResponse,
} from '../contracts';

// --- State ---

export type BridgeSessionState =
  | 'idle'
  | 'handshaking'
  | 'active'
  | 'refreshing'
  | 'expired'
  | 'error';

// --- Interface ---

export interface BridgeSessionManager {
  handshake(): Promise<BridgeHandshakeResponse>;
  refresh(): Promise<BridgeSessionRefreshResponse>;
  getToken(): string | null;
  getState(): BridgeSessionState;
  getSessionInfo(): BridgeSessionInfo | null;
  dispose(): void;
}

// --- Dependencies ---

export interface BridgeSessionManagerDeps {
  readonly port: number;
  readonly generateNonce: () => string;
  readonly getClientInfo: () => BridgeClientInfo;
  readonly onStateChange?: (state: BridgeSessionState) => void;
}

// --- Auto-refresh at 80% of TTL ---

const REFRESH_RATIO = 0.8;

// --- Factory ---

export function createBridgeSessionManager(
  deps: BridgeSessionManagerDeps,
): BridgeSessionManager {
  let state: BridgeSessionState = 'idle';
  let sessionInfo: BridgeSessionInfo | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;

  function setState(newState: BridgeSessionState): void {
    state = newState;
    deps.onStateChange?.(newState);
  }

  function baseUrl(): string {
    return `http://127.0.0.1:${deps.port}`;
  }

  function scheduleRefresh(expiresAt: string): void {
    clearRefreshTimer();

    const expiryMs = new Date(expiresAt).getTime();
    const nowMs = Date.now();
    const ttlMs = expiryMs - nowMs;

    if (ttlMs <= 0) {
      setState('expired');
      return;
    }

    const delayMs = Math.max(ttlMs * REFRESH_RATIO, 1000);
    refreshTimer = setTimeout(() => {
      void refresh().catch(() => {
        // Refresh failure is handled inside refresh()
      });
    }, delayMs);
  }

  function clearRefreshTimer(): void {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  async function handshake(): Promise<BridgeHandshakeResponse> {
    setState('handshaking');

    const body: BridgeHandshakeRequest = {
      nonce: deps.generateNonce(),
      client: deps.getClientInfo(),
    };

    try {
      const response = await fetch(
        `${baseUrl()}${BRIDGE_ROUTES.SESSION_HANDSHAKE.path}`,
        {
          method: BRIDGE_ROUTES.SESSION_HANDSHAKE.method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) {
        throw new BridgeError(
          'HANDSHAKE_FAILED',
          `Handshake returned ${response.status}`,
          response.status,
        );
      }

      const result = (await response.json()) as BridgeHandshakeResponse;
      sessionInfo = result.session;
      setState('active');
      scheduleRefresh(result.session.expiresAt);
      return result;
    } catch (error) {
      if (error instanceof BridgeError) {
        setState('error');
        throw error;
      }
      setState('error');
      throw new BridgeError(
        'HANDSHAKE_FAILED',
        error instanceof Error ? error.message : 'Handshake failed',
      );
    }
  }

  async function refresh(): Promise<BridgeSessionRefreshResponse> {
    setState('refreshing');

    const body: BridgeSessionRefreshRequest = {
      nonce: deps.generateNonce(),
      client: deps.getClientInfo(),
    };

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (sessionInfo?.token) {
        headers[BRIDGE_AUTH_HEADER] = sessionInfo.token;
      }

      const response = await fetch(
        `${baseUrl()}${BRIDGE_ROUTES.SESSION_REFRESH.path}`,
        {
          method: BRIDGE_ROUTES.SESSION_REFRESH.method,
          headers,
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) {
        if (response.status === 401) {
          setState('expired');
          throw new BridgeError('SESSION_EXPIRED', 'Session expired during refresh', 401);
        }
        throw new BridgeError(
          'HANDSHAKE_FAILED',
          `Refresh returned ${response.status}`,
          response.status,
        );
      }

      const result = (await response.json()) as BridgeSessionRefreshResponse;
      sessionInfo = result.session;
      setState('active');
      scheduleRefresh(result.session.expiresAt);
      return result;
    } catch (error) {
      if (error instanceof BridgeError) {
        if (state !== 'expired') setState('error');
        throw error;
      }
      setState('error');
      throw new BridgeError(
        'SESSION_EXPIRED',
        error instanceof Error ? error.message : 'Refresh failed',
      );
    }
  }

  function getToken(): string | null {
    return sessionInfo?.token ?? null;
  }

  function getState(): BridgeSessionState {
    return state;
  }

  function getSessionInfo(): BridgeSessionInfo | null {
    return sessionInfo;
  }

  function dispose(): void {
    clearRefreshTimer();
    sessionInfo = null;
    setState('idle');
  }

  return { handshake, refresh, getToken, getState, getSessionInfo, dispose };
}
