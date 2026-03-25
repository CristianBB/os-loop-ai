'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { SettingsStoreState } from './settings-store';

export const SettingsStoreContext = createContext<StoreApi<SettingsStoreState> | null>(null);

export function useSettingsStore<T>(selector: (state: SettingsStoreState) => T): T {
  const store = useContext(SettingsStoreContext);
  if (!store) throw new Error('useSettingsStore must be used within SettingsStoreContext.Provider');
  return useStore(store, selector);
}

export function useSettingsStoreApi(): StoreApi<SettingsStoreState> {
  const store = useContext(SettingsStoreContext);
  if (!store)
    throw new Error('useSettingsStoreApi must be used within SettingsStoreContext.Provider');
  return store;
}
