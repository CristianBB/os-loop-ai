import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { UUIDv7, WakeLockPreference } from '@/types';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface WakeLockStoreDeps {
  wakeLockManager: WakeLockManager;
  eventBus: RuntimeEventBus;
  loadPreference: () => Promise<WakeLockPreference>;
  savePreference: (pref: WakeLockPreference) => Promise<void>;
}

export interface WakeLockStoreState {
  active: boolean;
  activeRunId: UUIDv7 | null;
  preference: WakeLockPreference;
  loading: boolean;

  loadState: () => Promise<void>;
  updatePreference: (pref: WakeLockPreference) => Promise<void>;
}

export type WakeLockStore = StoreApi<WakeLockStoreState>;

export function createWakeLockStore(deps: WakeLockStoreDeps): WakeLockStore {
  const store = createStore<WakeLockStoreState>((set) => ({
    active: deps.wakeLockManager.isActive(),
    activeRunId: deps.wakeLockManager.activeRunId(),
    preference: 'ask_every_time',
    loading: false,

    async loadState() {
      set({ loading: true });
      const preference = await deps.loadPreference();
      set({
        active: deps.wakeLockManager.isActive(),
        activeRunId: deps.wakeLockManager.activeRunId(),
        preference,
        loading: false,
      });
    },

    async updatePreference(pref: WakeLockPreference) {
      await deps.savePreference(pref);
      set({ preference: pref });
    },
  }));

  // Subscribe to wake lock events
  deps.eventBus.subscribe('wake_lock.acquired', (event) => {
    store.setState({ active: true, activeRunId: event.payload.runId as UUIDv7 });
  });

  deps.eventBus.subscribe('wake_lock.released', () => {
    store.setState({ active: false, activeRunId: null });
  });

  deps.eventBus.subscribe('wake_lock.rejected', () => {
    store.setState({ active: false, activeRunId: null });
  });

  deps.eventBus.subscribe('wake_lock.reacquired', (event) => {
    store.setState({ active: true, activeRunId: event.payload.runId as UUIDv7 });
  });

  return store;
}
