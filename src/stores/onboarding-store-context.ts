import { createContext, useContext } from 'react';
import { useStore, type StoreApi } from 'zustand';
import type { OnboardingStoreState } from './onboarding-store';

export const OnboardingStoreContext = createContext<StoreApi<OnboardingStoreState> | null>(null);

export function useOnboardingStore<T>(selector: (state: OnboardingStoreState) => T): T {
  const store = useContext(OnboardingStoreContext);
  if (!store) {
    throw new Error('useOnboardingStore must be used within an OnboardingStoreContext.Provider');
  }
  return useStore(store, selector);
}
