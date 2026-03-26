import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  BridgeHealthResponse,
  BridgeCapabilityName,
  BridgePlatform,
} from '@/lib/bridge/contracts';
import { BRIDGE_DOWNLOAD_URLS } from '@/lib/bridge/contracts';
import type { BridgeDiscoveryResult } from '@/lib/bridge/discovery/bridge-discovery';
import type { BridgeSessionManager, BridgeSessionState } from '@/lib/bridge/session/bridge-session-manager';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { BridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';

// --- Connection status ---

export type BridgeConnectionStatus =
  | 'disconnected'
  | 'scanning'
  | 'connecting'
  | 'connected'
  | 'error';

// --- Store state ---

export interface BridgeStoreState {
  status: BridgeConnectionStatus;
  bridgeHealth: BridgeHealthResponse | null;
  port: number | null;
  sessionState: BridgeSessionState;
  capabilities: readonly BridgeCapabilityName[];
  error: string | null;
  downloadUrl: string | null;

  scan(): Promise<void>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}

// --- Dependencies ---

export interface BridgeStoreDeps {
  discoverBridge: () => Promise<BridgeDiscoveryResult | null>;
  createSessionManager: (port: number) => BridgeSessionManager;
  createHttpClient: (baseUrl: string, getToken: () => string | null) => BridgeHttpClient;
  createEventSource: (wsUrl: string) => BridgeEventSource;
  createEventRelay: (eventSource: BridgeEventSource) => BridgeEventRelay;
  detectPlatform: () => BridgePlatform | null;
}

export type BridgeStore = StoreApi<BridgeStoreState>;

// --- Factory ---

export function createBridgeStore(deps: BridgeStoreDeps): BridgeStore {
  let sessionManager: BridgeSessionManager | null = null;
  let eventSource: BridgeEventSource | null = null;
  let eventRelay: BridgeEventRelay | null = null;
  let httpClient: BridgeHttpClient | null = null;

  const store = createStore<BridgeStoreState>((set, get) => ({
    status: 'disconnected',
    bridgeHealth: null,
    port: null,
    sessionState: 'idle',
    capabilities: [],
    error: null,
    downloadUrl: resolveDownloadUrl(deps.detectPlatform()),

    async scan() {
      set({ status: 'scanning', error: null });
      try {
        const result = await deps.discoverBridge();
        if (result) {
          set({
            status: 'connecting',
            bridgeHealth: result.health,
            port: result.port,
            capabilities: result.health.capabilities,
          });
          // Auto-connect after discovery
          await get().connect();
        } else {
          set({ status: 'disconnected' });
        }
      } catch (error) {
        set({
          status: 'error',
          error: error instanceof Error ? error.message : 'Discovery failed',
        });
      }
    },

    async connect() {
      const { port: discoveredPort } = get();
      if (!discoveredPort) {
        set({ status: 'error', error: 'No bridge discovered' });
        return;
      }

      set({ status: 'connecting' });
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
          status: 'connected',
          sessionState: 'active',
          capabilities: handshakeResult.capabilities,
        });
      } catch (error) {
        set({
          status: 'error',
          sessionState: 'error',
          error: error instanceof Error ? error.message : 'Connection failed',
        });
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

      set({
        status: 'disconnected',
        bridgeHealth: null,
        port: null,
        sessionState: 'idle',
        capabilities: [],
        error: null,
      });
    },
  }));

  return store;
}

function resolveDownloadUrl(platform: BridgePlatform | null): string | null {
  if (!platform) return null;
  return BRIDGE_DOWNLOAD_URLS[platform] ?? null;
}
