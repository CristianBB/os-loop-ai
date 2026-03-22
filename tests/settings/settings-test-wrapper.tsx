import React from 'react';
import type { StoreApi } from 'zustand/vanilla';
import type { SettingsStoreState } from '@/stores/settings-store';
import { SettingsStoreContext } from '@/stores/settings-store-context';

export function SettingsTestWrapper({
  store,
  children,
}: {
  store: StoreApi<SettingsStoreState>;
  children: React.ReactNode;
}) {
  return <SettingsStoreContext.Provider value={store}>{children}</SettingsStoreContext.Provider>;
}
