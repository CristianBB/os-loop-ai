import React from 'react';
import { createOnboardingStore, type OnboardingStoreState } from '@/stores/onboarding-store';
import { OnboardingStoreContext } from '@/stores/onboarding-store-context';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { createChatStore } from '@/stores/chat-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import type { StoreApi } from 'zustand/vanilla';
import { createStore } from 'zustand/vanilla';
import {
  StubAgentDocumentRepository,
  StubSecretRecordRepository,
  StubCredentialBindingRepository,
  StubConversationSessionRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
  makeIdGen,
  makeTsGen,
} from './onboarding-test-helpers';

const AGENT_ID = '00000000-0000-7000-8000-000000000001' as UUIDv7;

export function createTestOnboardingStore(
  overrides: Partial<OnboardingStoreState> = {},
): StoreApi<OnboardingStoreState> {
  const store = createStore<OnboardingStoreState>(() => ({
    stage: 'not_started',
    loading: false,
    bootstrapProgress: null,
    bootstrapError: null,
    providerValidating: false,
    providerError: null,
    detectedLanguage: 'en',
    detect: async () => {},
    setDetectedLanguage: () => {},
    runBootstrap: async () => {},
    configureProvider: async () => {},
    startFirstChat: async () => '' as UUIDv7,
    resetAll: async () => {},
    retryBootstrap: async () => {},
    ...overrides,
  }));
  return store;
}

export function OnboardingTestProviders({
  children,
  onboardingStore,
}: {
  children: React.ReactNode;
  onboardingStore?: StoreApi<OnboardingStoreState>;
}) {
  const idGen = makeIdGen();
  const tsGen = makeTsGen();

  const store = React.useMemo(
    () => onboardingStore ?? createTestOnboardingStore(),
    [onboardingStore],
  );

  const bus = React.useMemo(
    () => createRuntimeEventBus({ idGen, tsGen }),
    [idGen, tsGen],
  );

  const chatStore = React.useMemo(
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
    [bus, idGen, tsGen],
  );

  return (
    <OnboardingStoreContext.Provider value={store}>
      <ChatStoreContext.Provider value={chatStore}>
        {children}
      </ChatStoreContext.Provider>
    </OnboardingStoreContext.Provider>
  );
}
