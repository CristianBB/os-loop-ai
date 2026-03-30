'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { CommandWhitelistStoreState } from './command-whitelist-store';

export const CommandWhitelistStoreContext = createContext<StoreApi<CommandWhitelistStoreState> | null>(null);

export function useCommandWhitelistStore<T>(selector: (state: CommandWhitelistStoreState) => T): T {
  const store = useContext(CommandWhitelistStoreContext);
  if (!store) {
    throw new Error('useCommandWhitelistStore must be used within a CommandWhitelistStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useCommandWhitelistStoreApi(): StoreApi<CommandWhitelistStoreState> {
  const store = useContext(CommandWhitelistStoreContext);
  if (!store) {
    throw new Error('useCommandWhitelistStoreApi must be used within a CommandWhitelistStoreContext.Provider');
  }
  return store;
}
