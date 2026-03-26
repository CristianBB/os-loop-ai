import type { UUIDv7, IsoDateString, WakeLockReleaseReason, WakeLockPreference } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';

export interface WakeLockManagerDeps {
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  policyEngine?: UnifiedPolicyEngine;
  getWakeLockPreference?: () => WakeLockPreference;
}

export interface WakeLockManager {
  acquire(runId: UUIDv7): Promise<boolean>;
  release(runId: UUIDv7, reason: WakeLockReleaseReason): Promise<void>;
  isActive(): boolean;
  activeRunId(): UUIDv7 | null;
  dispose(): void;
}

export function createWakeLockManager(deps: WakeLockManagerDeps): WakeLockManager {
  const { eventBus, idGen, tsGen } = deps;

  let sentinel: WakeLockSentinel | null = null;
  let currentRunId: UUIDv7 | null = null;
  let disposed = false;

  const onSentinelRelease = () => {
    if (sentinel && !disposed) {
      sentinel = null;
      const runId = currentRunId;
      if (runId) {
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'wake_lock.released',
          payload: { runId, reason: 'system' },
        });
      }
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && currentRunId && !sentinel && !disposed) {
      void reacquire(currentRunId);
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  async function reacquire(runId: UUIDv7): Promise<void> {
    if (!navigator.wakeLock) return;
    if (deps.policyEngine) {
      const preference = deps.getWakeLockPreference?.() ?? 'ask_every_time';
      const decision = deps.policyEngine.evaluate('wake_lock.acquire', {
        agentRunId: runId,
        userInitiated: false,
        wakeLockPreference: preference,
        hasActiveRunContext: true,
      });
      if (decision.outcome === 'deny') return;
    }
    try {
      sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', onSentinelRelease);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'wake_lock.reacquired',
        payload: { runId },
      });
    } catch {
      // Reacquire failed silently — not critical
    }
  }

  async function acquire(runId: UUIDv7): Promise<boolean> {
    if (deps.policyEngine) {
      const preference = deps.getWakeLockPreference?.() ?? 'ask_every_time';
      const decision = deps.policyEngine.evaluate('wake_lock.acquire', {
        agentRunId: runId,
        userInitiated: false,
        wakeLockPreference: preference,
        hasActiveRunContext: true,
      });
      if (decision.outcome === 'deny') {
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'wake_lock.rejected',
          payload: { runId, error: decision.message },
        });
        return false;
      }
    }

    if (!navigator.wakeLock) {
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'wake_lock.rejected',
        payload: { runId, error: 'Wake Lock API not available' },
      });
      return false;
    }

    // Release existing lock for a different run
    if (sentinel && currentRunId && currentRunId !== runId) {
      sentinel.removeEventListener('release', onSentinelRelease);
      await sentinel.release();
      sentinel = null;
      eventBus.emit({
        eventId: idGen(),
        runId: currentRunId,
        timestamp: tsGen(),
        type: 'wake_lock.released',
        payload: { runId: currentRunId, reason: 'explicit' },
      });
    }

    try {
      sentinel = await navigator.wakeLock.request('screen');
      currentRunId = runId;
      sentinel.addEventListener('release', onSentinelRelease);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'wake_lock.acquired',
        payload: { runId },
      });
      return true;
    } catch (err) {
      currentRunId = null;
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'wake_lock.rejected',
        payload: { runId, error: err instanceof Error ? err.message : String(err) },
      });
      return false;
    }
  }

  async function release(runId: UUIDv7, reason: WakeLockReleaseReason): Promise<void> {
    if (!sentinel || currentRunId !== runId) return;
    sentinel.removeEventListener('release', onSentinelRelease);
    await sentinel.release();
    sentinel = null;
    currentRunId = null;
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'wake_lock.released',
      payload: { runId, reason },
    });
  }

  function isActive(): boolean {
    return sentinel !== null;
  }

  function getActiveRunId(): UUIDv7 | null {
    return currentRunId;
  }

  function dispose(): void {
    disposed = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    if (sentinel) {
      sentinel.removeEventListener('release', onSentinelRelease);
      void sentinel.release();
      sentinel = null;
    }
    currentRunId = null;
  }

  return {
    acquire,
    release,
    isActive,
    activeRunId: getActiveRunId,
    dispose,
  };
}
