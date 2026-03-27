/**
 * Bridge runtime — orchestrates discovery, session, client, events, and relay.
 *
 * The bridge is optional. If no bridge is found, initialize() resolves
 * successfully and isAvailable() returns false.
 */

import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import type { BridgeHttpClient } from '../client/bridge-http-client';
import type { BridgeClientInfo } from '../contracts';
import { checkBridgeHealth, type BridgeHealthCheckOptions } from '../discovery/bridge-discovery';
import {
  createBridgeSessionManager,
  type BridgeSessionManager,
} from '../session/bridge-session-manager';
import {
  createBridgeHttpClient,
} from '../client/bridge-http-client';
import {
  createBridgeEventSource,
  type BridgeEventSource,
} from '../events/bridge-event-source';
import {
  createBridgeEventRelay,
  type BridgeEventRelay,
} from '../events/bridge-event-relay';

// --- Interface ---

export interface BridgeRuntime {
  initialize(options?: BridgeHealthCheckOptions): Promise<void>;
  shutdown(): Promise<void>;
  isAvailable(): boolean;
  getClient(): BridgeHttpClient | null;
}

// --- Dependencies ---

export interface BridgeRuntimeDeps {
  readonly runtimeEventBus: RuntimeEventBus;
  readonly idGen: () => UUIDv7;
  readonly tsGen: () => IsoDateString;
  readonly getClientInfo: () => BridgeClientInfo;
  readonly generateNonce: () => string;
  readonly port: number;
}

// --- Factory ---

export function createBridgeRuntime(deps: BridgeRuntimeDeps): BridgeRuntime {
  let sessionManager: BridgeSessionManager | null = null;
  let httpClient: BridgeHttpClient | null = null;
  let eventSource: BridgeEventSource | null = null;
  let eventRelay: BridgeEventRelay | null = null;
  let available = false;

  async function initialize(options?: BridgeHealthCheckOptions): Promise<void> {
    const result = await checkBridgeHealth(deps.port, options);
    if (!result || !result.protocolMatch) {
      available = false;
      return;
    }

    const port = result.port;

    sessionManager = createBridgeSessionManager({
      port,
      generateNonce: deps.generateNonce,
      getClientInfo: deps.getClientInfo,
    });

    const handshakeResult = await sessionManager.handshake();
    const session = handshakeResult.session;

    httpClient = createBridgeHttpClient({
      baseUrl: session.httpBaseUrl,
      getToken: () => sessionManager?.getToken() ?? null,
    });

    eventSource = createBridgeEventSource({
      wsUrl: session.wsUrl,
      reconnect: { enabled: true, maxRetries: 5, baseDelayMs: 1000 },
    });

    eventRelay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: deps.runtimeEventBus,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    });

    eventSource.connect();
    eventRelay.start();
    available = true;
  }

  async function shutdown(): Promise<void> {
    eventRelay?.stop();
    eventSource?.disconnect();
    sessionManager?.dispose();

    eventRelay = null;
    eventSource = null;
    sessionManager = null;
    httpClient = null;
    available = false;
  }

  function isAvailable(): boolean {
    return available;
  }

  function getClient(): BridgeHttpClient | null {
    return httpClient;
  }

  return { initialize, shutdown, isAvailable, getClient };
}
