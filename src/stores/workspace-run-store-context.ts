'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { WorkspaceRunStoreState } from './workspace-run-store';

export const WorkspaceRunStoreContext = createContext<StoreApi<WorkspaceRunStoreState> | null>(null);

export function useWorkspaceRunStore<T>(selector: (state: WorkspaceRunStoreState) => T): T {
  const store = useContext(WorkspaceRunStoreContext);
  if (!store) {
    throw new Error('useWorkspaceRunStore must be used within a WorkspaceRunStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useWorkspaceRunStoreApi(): StoreApi<WorkspaceRunStoreState> {
  const store = useContext(WorkspaceRunStoreContext);
  if (!store) {
    throw new Error('useWorkspaceRunStoreApi must be used within a WorkspaceRunStoreContext.Provider');
  }
  return store;
}
