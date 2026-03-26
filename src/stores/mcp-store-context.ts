'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { McpStoreState } from './mcp-store';

export const McpStoreContext = createContext<StoreApi<McpStoreState> | null>(null);

export function useMcpStore<T>(selector: (state: McpStoreState) => T): T {
  const store = useContext(McpStoreContext);
  if (!store) throw new Error('useMcpStore must be used within McpStoreContext.Provider');
  return useStore(store, selector);
}

export function useMcpStoreApi(): StoreApi<McpStoreState> {
  const store = useContext(McpStoreContext);
  if (!store) throw new Error('useMcpStoreApi must be used within McpStoreContext.Provider');
  return store;
}
