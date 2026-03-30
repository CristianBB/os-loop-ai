import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  BridgeHealthResponse,
  BridgeCapabilityName,
  BridgePlatform,
  BridgeStatus,
  BridgeActivationState,
} from '@/lib/bridge/contracts';
import { BRIDGE_DOWNLOAD_URLS, deriveBridgeStatus } from '@/lib/bridge/contracts';
import type { BridgeHealthCheckResult } from '@/lib/bridge/discovery/bridge-discovery';
import type { BridgeSessionManager, BridgeSessionState } from '@/lib/bridge/session/bridge-session-manager';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { BridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import {
  launchBridge as launchBridgeFn,
  focusBridge as focusBridgeFn,
  openBridgeSettings as openBridgeSettingsFn,
} from '@/lib/bridge/protocol/bridge-protocol-launch';
import type { ProtocolLaunchDeps } from '@/lib/bridge/protocol/bridge-protocol-launch';
import { createReconnectLoop } from '@/lib/bridge/reconnect/bridge-reconnect-loop';

export interface BridgeManagementState {
  configuredPort: number;
  bridgeConfiguredByUser: boolean;
  autoReconnectEnabled: boolean;
}

export interface BridgeRuntimeState {
  trayModeEnabled: boolean;
  listeningPort: number | null;
  defaultTimeoutMs: number;
  commandWhitelistCount: number;
}

export interface BridgeStoreState extends BridgeManagementState {
  bridgeStatus: BridgeStatus;
  activationState: BridgeActivationState;
  loading: boolean;
  bridgeHealth: BridgeHealthResponse | null;
  port: number | null;
  sessionState: BridgeSessionState;
  capabilities: readonly BridgeCapabilityName[];
  error: string | null;
  downloadUrl: string | null;
  bridgeRuntime: BridgeRuntimeState;

  initialize(): Promise<void>;
  scan(): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  activate(): Promise<void>;
  manualDisconnect(): Promise<void>;
  startReconnectLoop(): void;
  stopReconnectLoop(): void;
  launchBridge(): void;
  focusBridge(): void;
  openBridgeSettings(): void;
  getHttpClient(): BridgeHttpClient | null;
}

export interface BridgeStoreDeps {
  checkBridgeHealth: (port: number) => Promise<BridgeHealthCheckResult | null>;
  getConfiguredPort: () => number;
  createSessionManager: (
    port: number,
    callbacks?: { onStateChange?: (state: BridgeSessionState) => void },
  ) => BridgeSessionManager;
  createHttpClient: (baseUrl: string, getToken: () => string | null) => BridgeHttpClient;
  createEventSource: (
    wsUrl: string,
    callbacks?: { onDisconnect?: (reason: string) => void },
  ) => BridgeEventSource;
  createEventRelay: (eventSource: BridgeEventSource) => BridgeEventRelay;
  detectPlatform: () => BridgePlatform | null;
  protocolLaunchDeps?: ProtocolLaunchDeps;
  persistManagementState: (state: BridgeManagementState) => Promise<BridgeManagementState>;
  loadManagementState: () => Promise<BridgeManagementState>;
  ensureServer: () => void;
}

export type BridgeStore = StoreApi<BridgeStoreState>;

export function createBridgeStore(deps: BridgeStoreDeps): BridgeStore {
  let sessionManager: BridgeSessionManager | null = null;
  let eventSource: BridgeEventSource | null = null;
  let eventRelay: BridgeEventRelay | null = null;
  let httpClient: BridgeHttpClient | null = null;
  let discoveryResult: BridgeHealthCheckResult | null = null;
  let stopLoop: (() => void) | null = null;
  let eventUnsubscribers: Array<() => void> = [];

  function isReconnectEligible(state: BridgeManagementState): boolean {
    return state.bridgeConfiguredByUser && state.autoReconnectEnabled;
  }

  function deriveActivationState(
    state: BridgeManagementState,
    options?: { connected?: boolean; reconnecting?: boolean; connecting?: boolean },
  ): BridgeActivationState {
    if (options?.connected) return 'connected';
    if (options?.connecting) return 'connecting';
    if (!state.bridgeConfiguredByUser) return 'not_configured';
    if (!state.autoReconnectEnabled) return 'manually_disconnected';
    if (options?.reconnecting) return 'reconnecting';
    return 'disconnected';
  }

  function updateBridgeStatus(
    set: (partial: Partial<BridgeStoreState>) => void,
    sessionState: BridgeSessionState,
    errorCode: string | null,
  ): void {
    const bridgeStatus = deriveBridgeStatus({
      discoveryResult: discoveryResult
        ? { protocolVersion: discoveryResult.health.protocolVersion }
        : null,
      sessionState,
      errorCode,
    });
    set({ bridgeStatus });
  }

  function teardownConnection(clearDiscovery: boolean = true): void {
    for (const unsubscribe of eventUnsubscribers) {
      unsubscribe();
    }
    eventUnsubscribers = [];

    eventRelay?.stop();
    eventSource?.disconnect();
    sessionManager?.dispose();

    eventRelay = null;
    eventSource = null;
    sessionManager = null;
    httpClient = null;

    if (clearDiscovery) {
      discoveryResult = null;
    }
  }

  function syncManagementState(
    set: (partial: Partial<BridgeStoreState>) => void,
    state: BridgeManagementState,
  ): void {
    set({
      configuredPort: state.configuredPort,
      bridgeConfiguredByUser: state.bridgeConfiguredByUser,
      autoReconnectEnabled: state.autoReconnectEnabled,
    });
  }

  function resolveConfiguredPort(
    set: (partial: Partial<BridgeStoreState>) => void,
    get: () => BridgeStoreState,
  ): number {
    const configuredPort = deps.getConfiguredPort();
    if (get().configuredPort !== configuredPort) {
      set({ configuredPort });
    }
    return configuredPort;
  }

  function applyDiscoveryResult(
    set: (partial: Partial<BridgeStoreState>) => void,
    result: BridgeHealthCheckResult | null,
  ): void {
    discoveryResult = result;

    if (result) {
      set({
        bridgeHealth: result.health,
        port: result.port,
        capabilities: result.health.capabilities,
      });
      return;
    }

    set({
      bridgeHealth: null,
      port: null,
      capabilities: [],
    });
  }

  function handleRuntimeDisconnect(
    set: (partial: Partial<BridgeStoreState>) => void,
    get: () => BridgeStoreState,
    options?: { error?: string | null; errorCode?: string | null },
  ): void {
    teardownConnection();

    const managementState: BridgeManagementState = {
      configuredPort: get().configuredPort,
      bridgeConfiguredByUser: get().bridgeConfiguredByUser,
      autoReconnectEnabled: get().autoReconnectEnabled,
    };

    set({
      loading: false,
      bridgeHealth: null,
      port: null,
      sessionState: 'idle',
      capabilities: [],
      error: options?.error ?? null,
      activationState: deriveActivationState(managementState),
    });
    updateBridgeStatus(set, 'idle', options?.errorCode ?? 'BRIDGE_NOT_FOUND');

    if (isReconnectEligible(managementState)) {
      get().startReconnectLoop();
    }
  }

  const store = createStore<BridgeStoreState>((set, get) => ({
    bridgeStatus: 'unknown',
    activationState: 'not_configured',
    loading: false,
    bridgeHealth: null,
    port: null,
    sessionState: 'idle',
    capabilities: [],
    error: null,
    downloadUrl: resolveDownloadUrl(deps.detectPlatform()),
    configuredPort: deps.getConfiguredPort(),
    bridgeConfiguredByUser: false,
    autoReconnectEnabled: false,
    bridgeRuntime: {
      trayModeEnabled: false,
      listeningPort: null,
      defaultTimeoutMs: 300000,
      commandWhitelistCount: 0,
    },

    async initialize() {
      get().stopReconnectLoop();

      const managementState = await deps.loadManagementState();
      syncManagementState(set, managementState);
      set({
        activationState: deriveActivationState(managementState),
        error: null,
      });

      if (!managementState.bridgeConfiguredByUser) {
        return;
      }

      if (!managementState.autoReconnectEnabled) {
        teardownConnection();
        set({
          bridgeStatus: 'unknown',
          loading: false,
          bridgeHealth: null,
          port: null,
          sessionState: 'idle',
          capabilities: [],
          error: null,
          activationState: 'manually_disconnected',
        });
        return;
      }

      try {
        const result = await deps.checkBridgeHealth(managementState.configuredPort);
        applyDiscoveryResult(set, result);

        if (result?.protocolMatch) {
          await get().connect();
          if (get().sessionState === 'active') {
            set({ activationState: 'connected' });
            return;
          }
        } else if (result && !result.protocolMatch) {
          set({ activationState: 'disconnected' });
          updateBridgeStatus(set, 'idle', null);
          return;
        }
      } catch {
        applyDiscoveryResult(set, null);
      }

      set({ activationState: 'disconnected' });
      get().startReconnectLoop();
    },

    async scan() {
      const configuredPort = resolveConfiguredPort(set, get);
      set({ loading: true, error: null, configuredPort });

      try {
        const result = await deps.checkBridgeHealth(configuredPort);
        applyDiscoveryResult(set, result);

        if (result) {
          if (!result.protocolMatch) {
            set({ loading: false, activationState: deriveActivationState(get()) });
            updateBridgeStatus(set, 'idle', null);
            return;
          }

          await get().connect();
        } else {
          set({ loading: false, activationState: deriveActivationState(get()) });
          updateBridgeStatus(set, 'idle', 'BRIDGE_NOT_FOUND');
        }
      } catch (error) {
        applyDiscoveryResult(set, null);
        set({
          loading: false,
          error: error instanceof Error ? error.message : 'Discovery failed',
          activationState: deriveActivationState(get()),
        });
        updateBridgeStatus(set, 'error', 'CONNECTION_REFUSED');
      }
    },

    async connect() {
      const discoveredPort = get().port;
      if (!discoveredPort) {
        set({ loading: false, error: 'No bridge discovered' });
        updateBridgeStatus(set, 'error', 'BRIDGE_NOT_FOUND');
        return;
      }

      teardownConnection(false);
      set({
        loading: true,
        activationState: deriveActivationState(get(), { connecting: true }),
      });

      try {
        sessionManager = deps.createSessionManager(discoveredPort, {
          onStateChange: (sessionState) => {
            set({ sessionState });

            if (sessionState === 'active') {
              set({ activationState: 'connected' });
              updateBridgeStatus(set, 'active', null);
              get().stopReconnectLoop();
              return;
            }

            if (sessionState === 'expired') {
              handleRuntimeDisconnect(set, get, {
                error: 'Bridge session expired',
                errorCode: 'SESSION_EXPIRED',
              });
            }
          },
        });

        const handshakeResult = await sessionManager.handshake();
        const session = handshakeResult.session;
        httpClient = deps.createHttpClient(
          session.httpBaseUrl,
          () => sessionManager?.getToken() ?? null,
        );

        eventSource = deps.createEventSource(session.wsUrl, {
          onDisconnect: () => {
            handleRuntimeDisconnect(set, get, {
              error: 'Bridge connection lost',
              errorCode: 'BRIDGE_NOT_FOUND',
            });
          },
        });
        eventUnsubscribers = [
          eventSource.onEvent('bridge.session.expired', () => {
            handleRuntimeDisconnect(set, get, {
              error: 'Bridge session expired',
              errorCode: 'SESSION_EXPIRED',
            });
          }),
        ];
        eventRelay = deps.createEventRelay(eventSource);

        eventSource.connect();
        eventRelay.start();

        eventUnsubscribers.push(
          eventSource.onEvent('bridge.runtime.updated', (data: { trayModeEnabled: boolean; commandWhitelistCount: number }) => {
            set({
              bridgeRuntime: {
                ...get().bridgeRuntime,
                trayModeEnabled: data.trayModeEnabled,
                commandWhitelistCount: data.commandWhitelistCount,
              },
            });
          }),
        );

        set({
          loading: false,
          sessionState: 'active',
          capabilities: handshakeResult.capabilities,
          activationState: 'connected',
          error: null,
        });
        updateBridgeStatus(set, 'active', null);

        // Fetch bridge runtime info after connection is established (best-effort)
        void Promise.resolve()
          .then(() => httpClient.getBridgeRuntime())
          .then((runtime) => {
            set({
              bridgeRuntime: {
                trayModeEnabled: runtime.trayModeEnabled,
                listeningPort: runtime.listeningPort,
                defaultTimeoutMs: runtime.defaultTimeoutMs,
                commandWhitelistCount: runtime.commandWhitelistCount,
              },
            });
          })
          .catch(() => { /* runtime info is best-effort */ });
      } catch (error) {
        set({
          loading: false,
          sessionState: 'error',
          error: error instanceof Error ? error.message : 'Connection failed',
          activationState: deriveActivationState(get()),
        });
        updateBridgeStatus(set, 'error', 'HANDSHAKE_FAILED');

        if (isReconnectEligible(get())) {
          get().startReconnectLoop();
        }
      }
    },

    async disconnect() {
      get().stopReconnectLoop();
      teardownConnection();

      set({
        bridgeStatus: 'unknown',
        loading: false,
        bridgeHealth: null,
        port: null,
        sessionState: 'idle',
        capabilities: [],
        error: null,
        activationState: deriveActivationState(get()),
      });
    },

    async activate() {
      const nextManagementState = await deps.persistManagementState({
        configuredPort: deps.getConfiguredPort(),
        bridgeConfiguredByUser: true,
        autoReconnectEnabled: true,
      });

      syncManagementState(set, nextManagementState);
      set({ activationState: 'connecting', error: null });

      try {
        await get().scan();

        if (get().sessionState === 'active') {
          set({ activationState: 'connected' });
          return;
        }
      } catch {
        // scan/connect already sets runtime error state; fall through to reconnect loop
      }

      if (get().bridgeStatus !== 'outdated') {
        set({ activationState: 'disconnected' });
        get().startReconnectLoop();
      }
    },

    async manualDisconnect() {
      get().stopReconnectLoop();

      const configuredPort = resolveConfiguredPort(set, get);
      const nextManagementState = await deps.persistManagementState({
        configuredPort,
        bridgeConfiguredByUser: get().bridgeConfiguredByUser,
        autoReconnectEnabled: false,
      });

      syncManagementState(set, nextManagementState);
      teardownConnection();

      set({
        activationState: 'manually_disconnected',
        bridgeStatus: 'unknown',
        loading: false,
        bridgeHealth: null,
        port: null,
        sessionState: 'idle',
        capabilities: [],
        error: null,
      });
    },

    startReconnectLoop() {
      if (stopLoop || !isReconnectEligible(get())) return;

      stopLoop = createReconnectLoop({
        checkBridgeHealth: deps.checkBridgeHealth,
        getConfiguredPort: () => resolveConfiguredPort(set, get),
        ensureServer: deps.ensureServer,
        onTick: () => {
          set({ activationState: 'reconnecting', error: null });
        },
        onHealthy: async (result) => {
          applyDiscoveryResult(set, result);
          await get().connect();

          if (get().sessionState === 'active') {
            get().stopReconnectLoop();
          }
        },
        isConnected: () => get().activationState === 'connected' && get().sessionState === 'active',
        shouldReconnect: () => isReconnectEligible(get()),
      });
    },

    stopReconnectLoop() {
      if (stopLoop) {
        stopLoop();
        stopLoop = null;
      }
    },

    launchBridge() {
      launchBridgeFn(deps.protocolLaunchDeps);
    },

    focusBridge() {
      focusBridgeFn(deps.protocolLaunchDeps);
    },

    openBridgeSettings() {
      openBridgeSettingsFn(deps.protocolLaunchDeps);
    },

    getHttpClient() {
      return httpClient;
    },
  }));

  return store;
}

function resolveDownloadUrl(platform: BridgePlatform | null): string | null {
  if (!platform) return null;
  return BRIDGE_DOWNLOAD_URLS[platform] ?? null;
}
