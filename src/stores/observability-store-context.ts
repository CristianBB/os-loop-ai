'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { ObservabilityStoreState } from './observability-store';

export const ObservabilityStoreContext = createContext<StoreApi<ObservabilityStoreState> | null>(null);

export function useObservabilityStore<T>(selector: (state: ObservabilityStoreState) => T): T {
  const store = useContext(ObservabilityStoreContext);
  if (!store) {
    throw new Error('useObservabilityStore must be used within an ObservabilityStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useObservabilityStoreApi(): StoreApi<ObservabilityStoreState> {
  const store = useContext(ObservabilityStoreContext);
  if (!store) {
    throw new Error('useObservabilityStoreApi must be used within an ObservabilityStoreContext.Provider');
  }
  return store;
}
