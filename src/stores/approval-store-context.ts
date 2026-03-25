'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { ApprovalStoreState } from './approval-store';

export const ApprovalStoreContext = createContext<StoreApi<ApprovalStoreState> | null>(null);

export function useApprovalStore<T>(selector: (state: ApprovalStoreState) => T): T {
  const store = useContext(ApprovalStoreContext);
  if (!store) {
    throw new Error('useApprovalStore must be used within an ApprovalStoreContext.Provider');
  }
  return useStore(store, selector);
}

export function useApprovalStoreApi(): StoreApi<ApprovalStoreState> {
  const store = useContext(ApprovalStoreContext);
  if (!store) {
    throw new Error('useApprovalStoreApi must be used within an ApprovalStoreContext.Provider');
  }
  return store;
}
