'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { InboxStoreState } from './inbox-store';

export const InboxStoreContext = createContext<StoreApi<InboxStoreState> | null>(null);

export function useInboxStore<T>(selector: (state: InboxStoreState) => T): T {
  const store = useContext(InboxStoreContext);
  if (!store) {
    throw new Error('useInboxStore must be used within an InboxStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useInboxStoreApi(): StoreApi<InboxStoreState> {
  const store = useContext(InboxStoreContext);
  if (!store) {
    throw new Error('useInboxStoreApi must be used within an InboxStoreContext.Provider');
  }
  return store;
}
