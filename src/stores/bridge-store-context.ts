'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { BridgeStoreState } from './bridge-store';

export const BridgeStoreContext = createContext<StoreApi<BridgeStoreState> | null>(null);

export function useBridgeStore<T>(selector: (state: BridgeStoreState) => T): T {
  const store = useContext(BridgeStoreContext);
  if (!store) throw new Error('useBridgeStore must be used within BridgeStoreContext.Provider');
  return useStore(store, selector);
}
