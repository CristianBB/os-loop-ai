'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { SchedulerStoreState } from './scheduler-store';

export const SchedulerStoreContext = createContext<StoreApi<SchedulerStoreState> | null>(null);

export function useSchedulerStore<T>(selector: (state: SchedulerStoreState) => T): T {
  const store = useContext(SchedulerStoreContext);
  if (!store) {
    throw new Error('useSchedulerStore must be used within a SchedulerStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useSchedulerStoreApi(): StoreApi<SchedulerStoreState> {
  const store = useContext(SchedulerStoreContext);
  if (!store) {
    throw new Error('useSchedulerStoreApi must be used within a SchedulerStoreContext.Provider');
  }
  return store;
}
