import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createBridgeStore,
  type BridgeManagementState,
  type BridgeStoreDeps,
} from '@/stores/bridge-store';
import { makeBridgeHealthResponse, makeBridgeHandshakeResponse } from './bridge-test-helpers';
import type { BridgeSessionManager } from '@/lib/bridge/session/bridge-session-manager';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { BridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import type { BridgeSessionState } from '@/lib/bridge';

interface TestHarness {
  deps: BridgeStoreDeps;
  getPersistedState: () => BridgeManagementState;
  persistManagementState: ReturnType<typeof vi.fn>;
  loadManagementState: ReturnType<typeof vi.fn>;
  checkBridgeHealth: ReturnType<typeof vi.fn>;
  ensureServer: ReturnType<typeof vi.fn>;
  simulateTransportDisconnect: (reason?: string) => void;
  emitSessionState: (state: BridgeSessionState) => void;
}

function flushMicrotasks(): Promise<void> {
  return Promise.resolve().then(() => undefined);
}

describe('BridgeStore', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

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

  function makeHarness(overrides?: Partial<BridgeStoreDeps>): TestHarness {
    let persistedState: BridgeManagementState = {
      configuredPort: 47832,
      bridgeConfiguredByUser: false,
      autoReconnectEnabled: false,
    };
    let transportDisconnect: ((reason: string) => void) | undefined;
    let sessionStateChange: ((state: BridgeSessionState) => void) | undefined;

    const loadManagementState = vi.fn(async () => persistedState);
    const persistManagementState = vi.fn(async (next: BridgeManagementState) => {
      persistedState = { ...next };
      return persistedState;
    });
    const checkBridgeHealth = vi.fn(async (port: number) => ({
      port,
      health: makeBridgeHealthResponse({ discoveryPort: port }),
      protocolMatch: true,
    }));
    const ensureServer = vi.fn();

    const deps: BridgeStoreDeps = {
      checkBridgeHealth,
      getConfiguredPort: () => 47832,
      createSessionManager: vi.fn((_port: number, callbacks?: { onStateChange?: (state: BridgeSessionState) => void }) => {
        sessionStateChange = callbacks?.onStateChange;
        return makeMockSessionManager();
      }),
      createHttpClient: vi.fn(() => ({}) as BridgeHttpClient),
      createEventSource: vi.fn((_wsUrl: string, callbacks?: { onDisconnect?: (reason: string) => void }) => {
        transportDisconnect = callbacks?.onDisconnect;
        return makeMockEventSource();
      }),
      createEventRelay: vi.fn(() => makeMockEventRelay()),
      detectPlatform: () => 'macos',
      loadManagementState,
      persistManagementState,
      ensureServer,
      ...overrides,
    };

    return {
      deps,
      getPersistedState: () => persistedState,
      persistManagementState,
      loadManagementState,
      checkBridgeHealth,
      ensureServer,
      simulateTransportDisconnect: (reason = 'connection closed') => transportDisconnect?.(reason),
      emitSessionState: (state) => sessionStateChange?.(state),
    };
  }

  it('initial state is unknown with loading false', () => {
    const store = createBridgeStore(makeHarness().deps);
    const state = store.getState();
    expect(state.bridgeStatus).toBe('unknown');
    expect(state.activationState).toBe('not_configured');
    expect(state.loading).toBe(false);
    expect(state.bridgeHealth).toBeNull();
    expect(state.port).toBeNull();
    expect(state.error).toBeNull();
    expect(state.bridgeConfiguredByUser).toBe(false);
    expect(state.autoReconnectEnabled).toBe(false);
    expect(state.configuredPort).toBe(47832);
  });

  it('resolves download URL for detected platform', () => {
    const store = createBridgeStore(makeHarness({ detectPlatform: () => 'macos' }).deps);
    expect(store.getState().downloadUrl).toContain('macos');
  });

  it('download URL is null for unknown platform', () => {
    const store = createBridgeStore(makeHarness({ detectPlatform: () => null }).deps);
    expect(store.getState().downloadUrl).toBeNull();
  });

  it('scan transitions to available when bridge found', async () => {
    const store = createBridgeStore(makeHarness().deps);
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('available');
    expect(store.getState().loading).toBe(false);
    expect(store.getState().port).toBe(47832);
    expect(store.getState().bridgeHealth).not.toBeNull();
  });

  it('scan uses only the configured port once with no range fallback', async () => {
    const harness = makeHarness({
      getConfiguredPort: () => 49001,
    });
    const store = createBridgeStore(harness.deps);

    await store.getState().scan();

    expect(harness.checkBridgeHealth).toHaveBeenCalledTimes(1);
    expect(harness.checkBridgeHealth).toHaveBeenCalledWith(49001);
    expect(harness.deps.createSessionManager).toHaveBeenCalledWith(49001, expect.anything());
    expect(store.getState().port).toBe(49001);
  });

  it('scan transitions to not_installed when no bridge', async () => {
    const store = createBridgeStore(makeHarness({
      checkBridgeHealth: vi.fn(async (_port: number) => null),
    }).deps);
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('not_installed');
    expect(store.getState().loading).toBe(false);
  });

  it('scan transitions to not_installed on discovery error', async () => {
    const store = createBridgeStore(makeHarness({
      checkBridgeHealth: vi.fn(async (_port: number) => {
        throw new Error('network error');
      }),
    }).deps);
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('not_installed');
    expect(store.getState().error).toBe('network error');
    expect(store.getState().loading).toBe(false);
  });

  it('scan transitions to outdated on protocol mismatch', async () => {
    const store = createBridgeStore(makeHarness({
      checkBridgeHealth: vi.fn(async (_port: number) => ({
        port: 47832,
        health: makeBridgeHealthResponse({ protocolVersion: 'osloop.bridge.v0' }),
        protocolMatch: false,
      })),
    }).deps);
    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('outdated');
    expect(store.getState().loading).toBe(false);
    expect(store.getState().port).toBe(47832);
  });

  it('connect performs handshake and sets up WS', async () => {
    const mockSessionManager = makeMockSessionManager();
    const mockEventSource = makeMockEventSource();
    const mockEventRelay = makeMockEventRelay();

    const store = createBridgeStore(makeHarness({
      createSessionManager: vi.fn(() => mockSessionManager),
      createEventSource: vi.fn(() => mockEventSource),
      createEventRelay: vi.fn(() => mockEventRelay),
    }).deps);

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
    failingSessionManager.handshake = vi.fn(async () => {
      throw new Error('handshake failed');
    });

    const store = createBridgeStore(makeHarness({
      createSessionManager: vi.fn(() => failingSessionManager),
    }).deps);

    await store.getState().scan();

    expect(store.getState().bridgeStatus).toBe('handshake_failed');
    expect(store.getState().error).toBe('handshake failed');
    expect(store.getState().loading).toBe(false);
  });

  it('disconnect cleans up and resets runtime state', async () => {
    const mockSessionManager = makeMockSessionManager();
    const mockEventSource = makeMockEventSource();
    const mockEventRelay = makeMockEventRelay();

    const store = createBridgeStore(makeHarness({
      createSessionManager: vi.fn(() => mockSessionManager),
      createEventSource: vi.fn(() => mockEventSource),
      createEventRelay: vi.fn(() => mockEventRelay),
    }).deps);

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

  it('never-configured bridge does not start reconnect loop', async () => {
    vi.useFakeTimers();
    const harness = makeHarness({
      loadManagementState: vi.fn(async () => ({
        configuredPort: 47832,
        bridgeConfiguredByUser: false,
        autoReconnectEnabled: false,
      })),
    });
    const store = createBridgeStore(harness.deps);

    await store.getState().initialize();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(store.getState().activationState).toBe('not_configured');
    expect(harness.ensureServer).not.toHaveBeenCalled();
    expect(harness.checkBridgeHealth).not.toHaveBeenCalled();
  });

  it('configured bridge starts reconnect attempts after transport disconnect', async () => {
    vi.useFakeTimers();
    const checkBridgeHealth = vi.fn()
      .mockResolvedValueOnce({
        port: 47832,
        health: makeBridgeHealthResponse(),
        protocolMatch: true,
      })
      .mockResolvedValue(null);

    const harness = makeHarness({
      checkBridgeHealth,
      loadManagementState: vi.fn(async () => ({
        configuredPort: 47832,
        bridgeConfiguredByUser: true,
        autoReconnectEnabled: true,
      })),
    });
    const store = createBridgeStore(harness.deps);

    await store.getState().initialize();
    expect(store.getState().activationState).toBe('connected');

    harness.simulateTransportDisconnect('socket lost');
    await flushMicrotasks();

    expect(store.getState().activationState).toBe('reconnecting');
    expect(harness.ensureServer).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2_000);
    expect(checkBridgeHealth).toHaveBeenLastCalledWith(47832);
  });

  it('manual disconnect stops reconnect loop', async () => {
    vi.useFakeTimers();
    const harness = makeHarness({
      checkBridgeHealth: vi.fn(async () => null),
      loadManagementState: vi.fn(async () => ({
        configuredPort: 47832,
        bridgeConfiguredByUser: true,
        autoReconnectEnabled: true,
      })),
    });
    const store = createBridgeStore(harness.deps);

    await store.getState().initialize();
    expect(harness.ensureServer).toHaveBeenCalledTimes(1);

    harness.ensureServer.mockClear();
    harness.checkBridgeHealth.mockClear();

    await store.getState().manualDisconnect();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(store.getState().activationState).toBe('manually_disconnected');
    expect(store.getState().autoReconnectEnabled).toBe(false);
    expect(store.getState().bridgeConfiguredByUser).toBe(true);
    expect(harness.getPersistedState().configuredPort).toBe(47832);
    expect(harness.ensureServer).not.toHaveBeenCalled();
    expect(harness.checkBridgeHealth).not.toHaveBeenCalled();
  });

  it('explicit connect sets configured flags correctly', async () => {
    const harness = makeHarness({
      getConfiguredPort: () => 49001,
    });
    const store = createBridgeStore(harness.deps);

    await store.getState().activate();

    expect(harness.persistManagementState).toHaveBeenCalledWith({
      configuredPort: 49001,
      bridgeConfiguredByUser: true,
      autoReconnectEnabled: true,
    });
    expect(store.getState().configuredPort).toBe(49001);
    expect(store.getState().bridgeConfiguredByUser).toBe(true);
    expect(store.getState().autoReconnectEnabled).toBe(true);
    expect(store.getState().activationState).toBe('connected');
  });

  it('configuredPort persists across reloads', async () => {
    let persistedState: BridgeManagementState = {
      configuredPort: 47832,
      bridgeConfiguredByUser: false,
      autoReconnectEnabled: false,
    };

    const makePersistentHarness = (
      configuredPort: number,
      checkBridgeHealth: BridgeStoreDeps['checkBridgeHealth'],
    ) => makeHarness({
      getConfiguredPort: () => configuredPort,
      checkBridgeHealth,
      loadManagementState: vi.fn(async () => persistedState),
      persistManagementState: vi.fn(async (next: BridgeManagementState) => {
        persistedState = { ...next };
        return persistedState;
      }),
    });

    const firstHarness = makePersistentHarness(
      49001,
      vi.fn(async (port: number) => ({
        port,
        health: makeBridgeHealthResponse({ discoveryPort: port }),
        protocolMatch: true,
      })),
    );
    const firstStore = createBridgeStore(firstHarness.deps);

    await firstStore.getState().activate();
    expect(persistedState.configuredPort).toBe(49001);

    const secondCheckBridgeHealth = vi.fn(async () => null);
    const secondHarness = makePersistentHarness(47832, secondCheckBridgeHealth);
    const secondStore = createBridgeStore(secondHarness.deps);

    await secondStore.getState().initialize();

    expect(secondStore.getState().configuredPort).toBe(49001);
    expect(secondCheckBridgeHealth).toHaveBeenCalledWith(49001);
  });

  it('launchBridge calls setLocation with osloop://open', () => {
    const setLocation = vi.fn();
    const store = createBridgeStore(makeHarness({
      protocolLaunchDeps: { setLocation },
    }).deps);
    store.getState().launchBridge();
    expect(setLocation).toHaveBeenCalledWith('osloop://open');
  });

  it('focusBridge calls setLocation with osloop://focus', () => {
    const setLocation = vi.fn();
    const store = createBridgeStore(makeHarness({
      protocolLaunchDeps: { setLocation },
    }).deps);
    store.getState().focusBridge();
    expect(setLocation).toHaveBeenCalledWith('osloop://focus');
  });

  it('openBridgeSettings calls setLocation with osloop://settings', () => {
    const setLocation = vi.fn();
    const store = createBridgeStore(makeHarness({
      protocolLaunchDeps: { setLocation },
    }).deps);
    store.getState().openBridgeSettings();
    expect(setLocation).toHaveBeenCalledWith('osloop://settings');
  });
});
