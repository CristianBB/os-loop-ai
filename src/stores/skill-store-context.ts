'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from './skill-store';

export const SkillStoreContext = createContext<StoreApi<SkillStoreState> | null>(null);

export function useSkillStore<T>(selector: (state: SkillStoreState) => T): T {
  const store = useContext(SkillStoreContext);
  if (!store) throw new Error('useSkillStore must be used within SkillStoreContext.Provider');
  return useStore(store, selector);
}

export function useSkillStoreApi(): StoreApi<SkillStoreState> {
  const store = useContext(SkillStoreContext);
  if (!store) throw new Error('useSkillStoreApi must be used within SkillStoreContext.Provider');
  return store;
}
