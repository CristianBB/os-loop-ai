/**
 * Periodic reconnect loop for the bridge.
 *
 * Fires osloop://ensure-server to wake the bridge, then checks health
 * on the configured port. If the bridge responds with a matching protocol,
 * triggers the onHealthy callback which performs the handshake.
 */

import type { BridgeHealthCheckResult } from '../discovery/bridge-discovery';

export interface ReconnectLoopDeps {
  readonly checkBridgeHealth: (port: number) => Promise<BridgeHealthCheckResult | null>;
  readonly getConfiguredPort: () => number;
  readonly ensureServer: () => void;
  readonly onHealthy: (result: BridgeHealthCheckResult) => Promise<void>;
  readonly onTick: () => void;
  readonly isConnected: () => boolean;
  readonly shouldReconnect: () => boolean;
}

const DEFAULT_INTERVAL_MS = 20_000;
const ENSURE_SERVER_SETTLE_MS = 2_000;

export function createReconnectLoop(
  deps: ReconnectLoopDeps,
  intervalMs: number = DEFAULT_INTERVAL_MS,
): () => void {
  let active = true;
  let reconnecting = false;
  let handle: ReturnType<typeof setInterval> | null = null;

  function stop(): void {
    active = false;
    if (handle !== null) {
      clearInterval(handle);
      handle = null;
    }
  }

  async function tick(): Promise<void> {
    if (!active || reconnecting || deps.isConnected()) return;
    if (!deps.shouldReconnect()) {
      stop();
      return;
    }

    reconnecting = true;
    deps.onTick();

    try {
      deps.ensureServer();

      await new Promise<void>((resolve) => setTimeout(resolve, ENSURE_SERVER_SETTLE_MS));
      if (!active) return;
      if (!deps.shouldReconnect()) {
        stop();
        return;
      }

      const result = await deps.checkBridgeHealth(deps.getConfiguredPort());
      if (!active) return;
      if (!deps.shouldReconnect()) {
        stop();
        return;
      }

      if (result && result.protocolMatch) {
        await deps.onHealthy(result);
      }
    } catch {
      // Swallow — next tick will retry while reconnect remains enabled.
    } finally {
      reconnecting = false;
    }
  }

  void tick();
  handle = setInterval(() => void tick(), intervalMs);

  return stop;
}
