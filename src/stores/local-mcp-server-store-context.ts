'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { LocalMcpServerStoreState } from './local-mcp-server-store';

export const LocalMcpServerStoreContext = createContext<StoreApi<LocalMcpServerStoreState> | null>(null);

export function useLocalMcpServerStore<T>(selector: (state: LocalMcpServerStoreState) => T): T {
  const store = useContext(LocalMcpServerStoreContext);
  if (!store) throw new Error('useLocalMcpServerStore must be used within LocalMcpServerStoreContext.Provider');
  return useStore(store, selector);
}
