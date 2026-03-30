import React from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { ObservabilityStoreContext } from '@/stores/observability-store-context';
import { createObservabilityStore } from '@/stores/observability-store';
import type { ObservabilityStoreState } from '@/stores/observability-store';
import {
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubRuntimeEventLogRepository,
} from './observability-test-helpers';

export function createTestObservabilityStore(): StoreApi<ObservabilityStoreState> {
  return createObservabilityStore({
    runRepo: new StubAgentRunRepository(),
    runStepRepo: new StubAgentRunStepRepository(),
    eventLogRepo: new StubRuntimeEventLogRepository(),
  });
}

export function TestObservabilityProviders({
  store,
  children,
}: {
  store: StoreApi<ObservabilityStoreState>;
  children: React.ReactNode;
}) {
  return (
    <ObservabilityStoreContext.Provider value={store}>
      {children}
    </ObservabilityStoreContext.Provider>
  );
}
