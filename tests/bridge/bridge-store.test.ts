import { describe, it, expect, vi } from 'vitest';
import { createBridgeStore, type BridgeStoreDeps } from '@/stores/bridge-store';
import { makeBridgeHealthResponse, makeBridgeHandshakeResponse } from './bridge-test-helpers';
import type { BridgeSessionManager } from '@/lib/bridge/session/bridge-session-manager';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { BridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';

describe('BridgeStore', () => {
  function makeMockSessionManager(): BridgeSessionManager {
    return {
      handshake: vi.fn(async () => makeBridgeHandshakeResponse()),
      refresh: vi.fn(async () => makeBridgeHandshakeResponse()),
      getToken: vi.fn(() => 'test-token'),
      getState: vi.fn(() => 'active' as const),
      getSessionInfo: vi.fn(() => null),
      dispose: vi.fn(),
    };
  }

  function makeMockEventSource(): BridgeEventSource {
    return {
      connect: vi.fn(),
      disconnect: vi.fn(),
      onEvent: vi.fn(() => () => {}),
      onAny: vi.fn(() => () => {}),
      isConnected: vi.fn(() => false),
    };
  }

  function makeMockEventRelay(): BridgeEventRelay {
    return {
      start: vi.fn(),
      stop: vi.fn(),
    };
  }

  function makeDeps(overrides?: Partial<BridgeStoreDeps>): BridgeStoreDeps {
    return {
      discoverBridge: vi.fn(async () => ({
        port: 46321,
        health: makeBridgeHealthResponse(),
        protocolMatch: true,
      })),
      createSessionManager: vi.fn(() => makeMockSessionManager()),
      createHttpClient: vi.fn(() => ({}) as BridgeHttpClient),
      createEventSource: vi.fn(() => makeMockEventSource()),
      createEventRelay: vi.fn(() => makeMockEventRelay()),
      detectPlatform: () => 'macos',
      ...overrides,
    };
  }

  it('initial state is unknown with loading false', () => {
    const store = createBridgeStore(makeDeps());
    const state = store.getState();
    expect(state.bridgeStatus).toBe('unknown');
    expect(state.loading).toBe(false);
    expect(state.bridgeHealth).toBeNull();
    expect(state.port).toBeNull();
    expect(state.error).toBeNull();
  });

  it('resolves download URL for detected platform', () => {
    const store = createBridgeStore(makeDeps({ detectPlatform: () => 'macos' }));
    expect(store.getState().downloadUrl).toContain('macos');
  });

  it('download URL is null for unknown platform', () => {
    const store = createBridgeStore(makeDeps({ detectPlatform: () => null }));
    expect(store.getState().downloadUrl).toBeNull();
  });

  it('scan transitions to available when bridge found', async () => {
    const store = createBridgeStore(makeDeps());
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('available');
    expect(store.getState().loading).toBe(false);
    expect(store.getState().port).toBe(46321);
    expect(store.getState().bridgeHealth).not.toBeNull();
  });

  it('scan transitions to not_installed when no bridge', async () => {
    const store = createBridgeStore(makeDeps({
      discoverBridge: vi.fn(async () => null),
    }));
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('not_installed');
    expect(store.getState().loading).toBe(false);
  });

  it('scan transitions to not_installed on discovery error', async () => {
    const store = createBridgeStore(makeDeps({
      discoverBridge: vi.fn(async () => { throw new Error('network error'); }),
    }));
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('not_installed');
    expect(store.getState().error).toBe('network error');
    expect(store.getState().loading).toBe(false);
  });

  it('scan transitions to outdated on protocol mismatch', async () => {
    const store = createBridgeStore(makeDeps({
      discoverBridge: vi.fn(async () => ({
        port: 46321,
        health: makeBridgeHealthResponse({ protocolVersion: 'osloop.bridge.v0' }),
        protocolMatch: false,
      })),
    }));
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('outdated');
    expect(store.getState().loading).toBe(false);
    expect(store.getState().port).toBe(46321);
  });

  it('connect performs handshake and sets up WS', async () => {
    const mockSessionManager = makeMockSessionManager();
    const mockEventSource = makeMockEventSource();
    const mockEventRelay = makeMockEventRelay();

    const store = createBridgeStore(makeDeps({
      createSessionManager: vi.fn(() => mockSessionManager),
      createEventSource: vi.fn(() => mockEventSource),
      createEventRelay: vi.fn(() => mockEventRelay),
    }));

    await store.getState().scan();

    expect(mockSessionManager.handshake).toHaveBeenCalled();
    expect(mockEventSource.connect).toHaveBeenCalled();
    expect(mockEventRelay.start).toHaveBeenCalled();
    expect(store.getState().bridgeStatus).toBe('available');
    expect(store.getState().sessionState).toBe('active');
    expect(store.getState().loading).toBe(false);
  });

  it('connect error sets handshake_failed status', async () => {
    const failingSessionManager = makeMockSessionManager();
    failingSessionManager.handshake = vi.fn(async () => { throw new Error('handshake failed'); });

    const store = createBridgeStore(makeDeps({
      createSessionManager: vi.fn(() => failingSessionManager),
    }));

    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('handshake_failed');
    expect(store.getState().error).toBe('handshake failed');
    expect(store.getState().loading).toBe(false);
  });

  it('disconnect cleans up and resets state', async () => {
    const mockSessionManager = makeMockSessionManager();
    const mockEventSource = makeMockEventSource();
    const mockEventRelay = makeMockEventRelay();

    const store = createBridgeStore(makeDeps({
      createSessionManager: vi.fn(() => mockSessionManager),
      createEventSource: vi.fn(() => mockEventSource),
      createEventRelay: vi.fn(() => mockEventRelay),
    }));

    await store.getState().scan();
    expect(store.getState().bridgeStatus).toBe('available');

    await store.getState().disconnect();

    expect(mockEventRelay.stop).toHaveBeenCalled();
    expect(mockEventSource.disconnect).toHaveBeenCalled();
    expect(mockSessionManager.dispose).toHaveBeenCalled();
    expect(store.getState().bridgeStatus).toBe('unknown');
    expect(store.getState().loading).toBe(false);
    expect(store.getState().bridgeHealth).toBeNull();
    expect(store.getState().port).toBeNull();
  });

  it('launchBridge calls setLocation with osloop://open', () => {
    const setLocation = vi.fn();
    const store = createBridgeStore(makeDeps({
      protocolLaunchDeps: { setLocation },
    }));
    store.getState().launchBridge();
    expect(setLocation).toHaveBeenCalledWith('osloop://open');
  });

  it('focusBridge calls setLocation with osloop://focus', () => {
    const setLocation = vi.fn();
    const store = createBridgeStore(makeDeps({
      protocolLaunchDeps: { setLocation },
    }));
    store.getState().focusBridge();
    expect(setLocation).toHaveBeenCalledWith('osloop://focus');
  });

  it('openBridgeSettings calls setLocation with osloop://settings', () => {
    const setLocation = vi.fn();
    const store = createBridgeStore(makeDeps({
      protocolLaunchDeps: { setLocation },
    }));
    store.getState().openBridgeSettings();
    expect(setLocation).toHaveBeenCalledWith('osloop://settings');
  });
});
