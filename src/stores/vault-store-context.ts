'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { VaultStoreState } from './vault-store';

export const VaultStoreContext = createContext<StoreApi<VaultStoreState> | null>(null);

export function useVaultStore<T>(selector: (state: VaultStoreState) => T): T {
  const store = useContext(VaultStoreContext);
  if (!store) {
    throw new Error('useVaultStore must be used within a VaultStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useVaultStoreApi(): StoreApi<VaultStoreState> {
  const store = useContext(VaultStoreContext);
  if (!store) {
    throw new Error('useVaultStoreApi must be used within a VaultStoreContext.Provider');
  }
  return store;
}
