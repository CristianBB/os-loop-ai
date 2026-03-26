import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  BridgeHealthResponse,
  BridgeCapabilityName,
  BridgePlatform,
  BridgeStatus,
} from '@/lib/bridge/contracts';
import { BRIDGE_DOWNLOAD_URLS, deriveBridgeStatus } from '@/lib/bridge/contracts';
import type { BridgeDiscoveryResult } from '@/lib/bridge/discovery/bridge-discovery';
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

// --- Store state ---

export interface BridgeStoreState {
  bridgeStatus: BridgeStatus;
  loading: boolean;
  bridgeHealth: BridgeHealthResponse | null;
  port: number | null;
  sessionState: BridgeSessionState;
  capabilities: readonly BridgeCapabilityName[];
  error: string | null;
  downloadUrl: string | null;

  scan(): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  launchBridge(): void;
  focusBridge(): void;
  openBridgeSettings(): void;
  getHttpClient(): BridgeHttpClient | null;
}

// --- Dependencies ---

export interface BridgeStoreDeps {
  discoverBridge: () => Promise<BridgeDiscoveryResult | null>;
  createSessionManager: (port: number) => BridgeSessionManager;
  createHttpClient: (baseUrl: string, getToken: () => string | null) => BridgeHttpClient;
  createEventSource: (wsUrl: string) => BridgeEventSource;
  createEventRelay: (eventSource: BridgeEventSource) => BridgeEventRelay;
  detectPlatform: () => BridgePlatform | null;
  protocolLaunchDeps?: ProtocolLaunchDeps;
}

export type BridgeStore = StoreApi<BridgeStoreState>;

// --- Factory ---

export function createBridgeStore(deps: BridgeStoreDeps): BridgeStore {
  let sessionManager: BridgeSessionManager | null = null;
  let eventSource: BridgeEventSource | null = null;
  let eventRelay: BridgeEventRelay | null = null;
  let httpClient: BridgeHttpClient | null = null;
  let discoveryResult: BridgeDiscoveryResult | null = null;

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

  const store = createStore<BridgeStoreState>((set, get) => ({
    bridgeStatus: 'unknown',
    loading: false,
    bridgeHealth: null,
    port: null,
    sessionState: 'idle',
    capabilities: [],
    error: null,
    downloadUrl: resolveDownloadUrl(deps.detectPlatform()),

    async scan() {
      set({ loading: true, error: null });
      try {
        const result = await deps.discoverBridge();
        discoveryResult = result;

        if (result) {
          if (!result.protocolMatch) {
            set({
              loading: false,
              bridgeHealth: result.health,
              port: result.port,
              capabilities: result.health.capabilities,
            });
            updateBridgeStatus(set, 'idle', null);
            return;
          }

          set({
            bridgeHealth: result.health,
            port: result.port,
            capabilities: result.health.capabilities,
          });
          // Auto-connect after discovery
          await get().connect();
        } else {
          set({ loading: false });
          updateBridgeStatus(set, 'idle', 'BRIDGE_NOT_FOUND');
        }
      } catch (error) {
        set({
          loading: false,
          error: error instanceof Error ? error.message : 'Discovery failed',
        });
        updateBridgeStatus(set, 'error', 'CONNECTION_REFUSED');
      }
    },

    async connect() {
      const { port: discoveredPort } = get();
      if (!discoveredPort) {
        set({ loading: false, error: 'No bridge discovered' });
        updateBridgeStatus(set, 'error', 'BRIDGE_NOT_FOUND');
        return;
      }

      set({ loading: true });
      try {
        sessionManager = deps.createSessionManager(discoveredPort);
        const handshakeResult = await sessionManager.handshake();

        const session = handshakeResult.session;
        httpClient = deps.createHttpClient(
          session.httpBaseUrl,
          () => sessionManager?.getToken() ?? null,
        );

        eventSource = deps.createEventSource(session.wsUrl);
        eventRelay = deps.createEventRelay(eventSource);

        eventSource.connect();
        eventRelay.start();

        set({
          loading: false,
          sessionState: 'active',
          capabilities: handshakeResult.capabilities,
        });
        updateBridgeStatus(set, 'active', null);
      } catch (error) {
        set({
          loading: false,
          sessionState: 'error',
          error: error instanceof Error ? error.message : 'Connection failed',
        });
        updateBridgeStatus(set, 'error', 'HANDSHAKE_FAILED');
      }
    },

    async disconnect() {
      eventRelay?.stop();
      eventSource?.disconnect();
      sessionManager?.dispose();

      eventRelay = null;
      eventSource = null;
      sessionManager = null;
      httpClient = null;
      discoveryResult = null;

      set({
        bridgeStatus: 'unknown',
        loading: false,
        bridgeHealth: null,
        port: null,
        sessionState: 'idle',
        capabilities: [],
        error: null,
      });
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
