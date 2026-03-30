/**
 * Wake lock router — routes acquire/release to browser or bridge backend
 * based on availability and user preference.
 */

import type { UUIDv7, IsoDateString, WakeLockReleaseReason } from '@/types';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { WakeLockManager } from './wake-lock-manager';

export interface WakeLockRouterDeps {
  readonly browserManager: WakeLockManager;
  readonly bridgeClient: BridgeHttpClient | null;
  readonly getBridgeAvailable: () => boolean;
  readonly getPreference: () => BridgeCapabilityPreference;
  readonly eventBus: RuntimeEventBus;
  readonly idGen: () => UUIDv7;
  readonly tsGen: () => IsoDateString;
}

type ActiveBackend = 'browser' | 'bridge';

export function createWakeLockRouter(deps: WakeLockRouterDeps): WakeLockManager {
  let activeBackend: ActiveBackend | null = null;
  let currentRunId: UUIDv7 | null = null;
  let bridgeLockId: string | null = null;

  function shouldUseBridge(): boolean {
    const pref = deps.getPreference();
    const available = deps.getBridgeAvailable() && deps.bridgeClient !== null;
    if (pref === 'prefer_browser') return false;
    if (pref === 'prefer_bridge') return available;
    // auto: browser first, bridge is fallback only
    return false;
  }

  async function acquireViaBridge(runId: UUIDv7): Promise<boolean> {
    if (!deps.bridgeClient || !deps.getBridgeAvailable()) return false;
    try {
      const response = await deps.bridgeClient.acquireAwake({
        mode: 'prevent-app-suspension',
        reason: 'agent-runtime-wake-lock',
        runId,
      });
      bridgeLockId = response.lockId;
      currentRunId = runId;
      activeBackend = 'bridge';
      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId,
        timestamp: deps.tsGen(),
        type: 'wake_lock.acquired',
        payload: { runId },
      });
      return true;
    } catch {
      return false;
    }
  }

  async function acquire(runId: UUIDv7): Promise<boolean> {
    if (shouldUseBridge()) {
      return acquireViaBridge(runId);
    }

    // Browser path (or auto mode: try browser first)
    const acquired = await deps.browserManager.acquire(runId);
    if (acquired) {
      activeBackend = 'browser';
      currentRunId = runId;
      return true;
    }

    // Auto fallback to bridge
    const pref = deps.getPreference();
    if (pref === 'auto' && deps.getBridgeAvailable() && deps.bridgeClient) {
      return acquireViaBridge(runId);
    }

    return false;
  }

  async function release(runId: UUIDv7, reason: WakeLockReleaseReason): Promise<void> {
    if (!currentRunId || currentRunId !== runId) return;

    if (activeBackend === 'browser') {
      await deps.browserManager.release(runId, reason);
    } else if (activeBackend === 'bridge' && bridgeLockId && deps.bridgeClient) {
      await deps.bridgeClient.releaseAwake({ lockId: bridgeLockId });
      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId,
        timestamp: deps.tsGen(),
        type: 'wake_lock.released',
        payload: { runId, reason },
      });
    }

    activeBackend = null;
    currentRunId = null;
    bridgeLockId = null;
  }

  function isActive(): boolean {
    return activeBackend !== null && currentRunId !== null;
  }

  function activeRunIdFn(): UUIDv7 | null {
    return currentRunId;
  }

  function dispose(): void {
    deps.browserManager.dispose();
    if (activeBackend === 'bridge' && bridgeLockId && deps.bridgeClient) {
      void deps.bridgeClient.releaseAwake({ lockId: bridgeLockId }).catch(() => {});
    }
    activeBackend = null;
    currentRunId = null;
    bridgeLockId = null;
  }

  return {
    acquire,
    release,
    isActive,
    activeRunId: activeRunIdFn,
    dispose,
  };
}
