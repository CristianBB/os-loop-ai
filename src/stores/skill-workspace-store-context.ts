'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillWorkspaceStoreState } from './skill-workspace-store';

export const SkillWorkspaceStoreContext = createContext<StoreApi<SkillWorkspaceStoreState> | null>(null);

export function useSkillWorkspaceStore<T>(selector: (state: SkillWorkspaceStoreState) => T): T {
  const store = useContext(SkillWorkspaceStoreContext);
  if (!store) {
    throw new Error('useSkillWorkspaceStore must be used within a SkillWorkspaceStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useSkillWorkspaceStoreApi(): StoreApi<SkillWorkspaceStoreState> {
  const store = useContext(SkillWorkspaceStoreContext);
  if (!store) {
    throw new Error('useSkillWorkspaceStoreApi must be used within a SkillWorkspaceStoreContext.Provider');
  }
  return store;
}
