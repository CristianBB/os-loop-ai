/**
 * Bridge health check — probes a single configured port for a running bridge instance.
 */

import { BRIDGE_PROTOCOL_VERSION } from '../contracts';
import { buildBridgeHealthUrl } from '../config/bridge-config';
import type { BridgeHealthResponse } from '../contracts';

export interface BridgeHealthCheckResult {
  readonly port: number;
  readonly health: BridgeHealthResponse;
  readonly protocolMatch: boolean;
}

export interface BridgeHealthCheckOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

const DEFAULT_PROBE_TIMEOUT_MS = 1500;

/**
 * Check whether a bridge is running on the given port.
 * Returns the health response or null if no bridge is reachable.
 * Silent: never throws, never logs on failure.
 */
export async function checkBridgeHealth(
  port: number,
  options?: BridgeHealthCheckOptions,
): Promise<BridgeHealthCheckResult | null> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
  const externalSignal = options?.signal;

  if (externalSignal?.aborted) return null;

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const url = buildBridgeHealthUrl(port);

    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) return null;

    const health = (await response.json()) as BridgeHealthResponse;
    const protocolMatch = health.protocolVersion === BRIDGE_PROTOCOL_VERSION;

    return { port, health, protocolMatch };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutTimer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
