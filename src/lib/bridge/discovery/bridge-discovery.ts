/**
 * Bridge discovery — probes localhost ports to find a running bridge instance.
 */

import {
  BRIDGE_DISCOVERY_PORTS,
  BRIDGE_PROTOCOL_VERSION,
  BRIDGE_ROUTES,
} from '../contracts';
import type { BridgeHealthResponse } from '../contracts';

export interface BridgeDiscoveryResult {
  readonly port: number;
  readonly health: BridgeHealthResponse;
}

export interface BridgeDiscoveryOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

const DEFAULT_PROBE_TIMEOUT_MS = 1500;

/**
 * Discover a running bridge by probing ports 46321-46330 in parallel.
 * Returns the first valid health response or null if no bridge is found.
 * Silent: never throws, never logs on failure.
 */
export async function discoverBridge(
  options?: BridgeDiscoveryOptions,
): Promise<BridgeDiscoveryResult | null> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
  const externalSignal = options?.signal;

  if (externalSignal?.aborted) return null;

  // Race all port probes — first valid health wins
  const raceController = new AbortController();

  // Link external signal to our internal controller
  const onExternalAbort = () => raceController.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const probes = BRIDGE_DISCOVERY_PORTS.map((port) =>
      probePort(port, timeoutMs, raceController.signal),
    );

    // Promise.any resolves with the first fulfilled promise
    const result = await Promise.any(probes).catch(() => null);

    // Cancel remaining probes
    raceController.abort();

    return result;
  } finally {
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

async function probePort(
  port: number,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<BridgeDiscoveryResult> {
  const url = `http://127.0.0.1:${port}${BRIDGE_ROUTES.HEALTH.path}`;

  const timeoutId = setTimeout(() => {
    // No-op if already aborted
  }, timeoutMs);

  try {
    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => controller.abort(), timeoutMs);

    // Link parent signal
    const onParentAbort = () => controller.abort();
    signal.addEventListener('abort', onParentAbort, { once: true });

    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const health = (await response.json()) as BridgeHealthResponse;

      // Validate protocol version
      if (health.protocolVersion !== BRIDGE_PROTOCOL_VERSION) {
        throw new Error(
          `Protocol mismatch: expected ${BRIDGE_PROTOCOL_VERSION}, got ${health.protocolVersion}`,
        );
      }

      return { port, health };
    } finally {
      clearTimeout(timeoutTimer);
      signal.removeEventListener('abort', onParentAbort);
    }
  } finally {
    clearTimeout(timeoutId);
  }
}
