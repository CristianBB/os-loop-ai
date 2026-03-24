import React from 'react';
import { createStore } from 'zustand/vanilla';
import { createChatStore } from '@/stores/chat-store';
import { ChatStoreContext, EventBusContext } from '@/stores/chat-store-context';
import { OnboardingStoreContext } from '@/stores/onboarding-store-context';
import { ApprovalStoreContext } from '@/stores/approval-store-context';
import type { OnboardingStoreState } from '@/stores/onboarding-store';
import type { ApprovalStoreState } from '@/stores/approval-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import {
  StubConversationSessionRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
} from './chat-test-helpers';

const AGENT_ID = '00000000-0000-7000-8000-000000000001' as UUIDv7;
let counter = 5000;
const idGen = () => `01942e8f-8e3a-7000-8000-${String(++counter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => new Date().toISOString() as IsoDateString;

function createStubOnboardingStore() {
  return createStore<OnboardingStoreState>(() => ({
    stage: 'onboarding_complete',
    loading: false,
    bootstrapProgress: null,
    bootstrapError: null,
    providerValidating: false,
    providerError: null,
    detectedLanguage: 'en',
    detect: async () => {},
    runBootstrap: async () => {},
    configureProvider: async () => {},
    startFirstChat: async () => '' as UUIDv7,
    resetAll: async () => {},
    retryBootstrap: async () => {},
  }));
}

function createStubApprovalStore() {
  return createStore<ApprovalStoreState>(() => ({
    pendingApprovals: [],
    resolvedApprovals: [],
    selectedApprovalId: null,
    loading: false,
    error: null,
    loadPendingApprovals: async () => {},
    loadResolvedApprovals: async () => {},
    approveRequest: async () => {},
    denyRequest: async () => {},
    cancelRequest: async () => {},
    selectApproval: () => {},
  }));
}

export function TestProviders({ children }: { children: React.ReactNode }) {
  const bus = React.useMemo(() => createRuntimeEventBus({ idGen, tsGen }), []);
  const store = React.useMemo(
    () =>
      createChatStore({
        sessionRepo: new StubConversationSessionRepository(),
        messageRepo: new StubConversationMessageRepository(),
        checkpointRepo: new StubCheckpointSummaryRepository(),
        eventBus: bus,
        agentId: AGENT_ID,
        idGen,
        tsGen,
      }),
    [bus],
  );
  const onboardingStore = React.useMemo(() => createStubOnboardingStore(), []);
  const approvalStore = React.useMemo(() => createStubApprovalStore(), []);

  return (
    <OnboardingStoreContext.Provider value={onboardingStore}>
      <ApprovalStoreContext.Provider value={approvalStore}>
        <ChatStoreContext.Provider value={store}>
          <EventBusContext.Provider value={bus}>{children}</EventBusContext.Provider>
        </ChatStoreContext.Provider>
      </ApprovalStoreContext.Provider>
    </OnboardingStoreContext.Provider>
  );
}
