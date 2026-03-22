import React from 'react';
import type { StoreApi } from 'zustand/vanilla';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import { SchedulerStoreContext } from '@/stores/scheduler-store-context';

export function SchedulerTestWrapper({
  store,
  children,
}: {
  store: StoreApi<SchedulerStoreState>;
  children: React.ReactNode;
}) {
  return (
    <SchedulerStoreContext.Provider value={store}>
      {children}
    </SchedulerStoreContext.Provider>
  );
}
