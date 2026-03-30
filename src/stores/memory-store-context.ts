'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { MemoryStoreState } from './memory-store';

export const MemoryStoreContext = createContext<StoreApi<MemoryStoreState> | null>(null);

export function useMemoryStore<T>(selector: (state: MemoryStoreState) => T): T {
  const store = useContext(MemoryStoreContext);
  if (!store) {
    throw new Error('useMemoryStore must be used within a MemoryStoreContext.Provider');
  }
  return useStore(store, selector);
}
