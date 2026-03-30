'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { AgentDocumentStoreState } from './agent-document-store';

export const AgentDocumentStoreContext = createContext<StoreApi<AgentDocumentStoreState> | null>(null);

export function useAgentDocumentStore<T>(selector: (state: AgentDocumentStoreState) => T): T {
  const store = useContext(AgentDocumentStoreContext);
  if (!store) throw new Error('useAgentDocumentStore must be used within AgentDocumentStoreContext.Provider');
  return useStore(store, selector);
}

export function useAgentDocumentStoreApi(): StoreApi<AgentDocumentStoreState> {
  const store = useContext(AgentDocumentStoreContext);
  if (!store) throw new Error('useAgentDocumentStoreApi must be used within AgentDocumentStoreContext.Provider');
  return store;
}
