'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import type { ChatStoreState } from './chat-store';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export const ChatStoreContext = createContext<StoreApi<ChatStoreState> | null>(null);
export const EventBusContext = createContext<RuntimeEventBus | null>(null);

export function useChatStore<T>(selector: (state: ChatStoreState) => T): T {
  const store = useContext(ChatStoreContext);
  if (!store) throw new Error('useChatStore must be used within ChatStoreContext.Provider');
  return useStore(store, selector);
}

export function useChatStoreApi(): StoreApi<ChatStoreState> {
  const store = useContext(ChatStoreContext);
  if (!store) throw new Error('useChatStoreApi must be used within ChatStoreContext.Provider');
  return store;
}

export function useEventBus(): RuntimeEventBus {
  const bus = useContext(EventBusContext);
  if (!bus) throw new Error('useEventBus must be used within EventBusContext.Provider');
  return bus;
}
