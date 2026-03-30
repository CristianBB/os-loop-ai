'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { FilesystemStoreState } from './filesystem-store';

export const FilesystemStoreContext = createContext<StoreApi<FilesystemStoreState> | null>(null);

export function useFilesystemStore<T>(selector: (state: FilesystemStoreState) => T): T {
  const store = useContext(FilesystemStoreContext);
  if (!store) throw new Error('useFilesystemStore must be used within FilesystemStoreContext.Provider');
  return useStore(store, selector);
}
