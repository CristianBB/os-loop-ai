'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { WakeLockStoreState } from './wake-lock-store';

export const WakeLockStoreContext = createContext<StoreApi<WakeLockStoreState> | null>(null);

export function useWakeLockStore<T>(selector: (state: WakeLockStoreState) => T): T {
  const store = useContext(WakeLockStoreContext);
  if (!store) throw new Error('useWakeLockStore must be used within WakeLockStoreContext.Provider');
  return useStore(store, selector);
}
