'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { VoiceStoreState } from './voice-store';

export const VoiceStoreContext = createContext<StoreApi<VoiceStoreState> | null>(null);

export function useVoiceStore<T>(selector: (state: VoiceStoreState) => T): T {
  const store = useContext(VoiceStoreContext);
  if (!store) throw new Error('useVoiceStore must be used within VoiceStoreContext.Provider');
  return useStore(store, selector);
}

export function useVoiceStoreApi(): StoreApi<VoiceStoreState> {
  const store = useContext(VoiceStoreContext);
  if (!store) throw new Error('useVoiceStoreApi must be used within VoiceStoreContext.Provider');
  return store;
}
