import React from 'react';
import { createStore } from 'zustand/vanilla';
import { createChatStore } from '@/stores/chat-store';
import { ChatStoreContext, EventBusContext } from '@/stores/chat-store-context';
import { OnboardingStoreContext } from '@/stores/onboarding-store-context';
import { ApprovalStoreContext } from '@/stores/approval-store-context';
import { InboxStoreContext } from '@/stores/inbox-store-context';
import type { InboxStoreState } from '@/stores/inbox-store';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { createVaultStore } from '@/stores/vault-store';
import type { VaultStoreDeps } from '@/stores/vault-store';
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
    setDetectedLanguage: () => {},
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
  const inboxStore = React.useMemo(() => createStore<InboxStoreState>(() => ({
    items: [],
    loading: false,
    error: null,
    pendingCount: 0,
    unreadCount: 0,
    loadInbox: async () => {},
    dismissItem: () => {},
    markAsRead: async () => {},
    deleteItem: async () => {},
  })), []);
  const vaultStore = React.useMemo(() => {
    const noopRepo = { get: async () => undefined, getAll: async () => [], put: async (x: { id: string }) => x.id, bulkPut: async (items: Array<{ id: string }>) => items.map((i) => i.id), delete: async () => {}, count: async () => 0, clear: async () => {} };
    const deps: VaultStoreDeps = {
      secretRepo: { ...noopRepo, getByName: async () => undefined } as VaultStoreDeps['secretRepo'],
      bindingRepo: { ...noopRepo, getBySecretId: async () => [], getByTarget: async () => [], getActive: async () => [] } as VaultStoreDeps['bindingRepo'],
      idGen,
      tsGen,
    };
    return createVaultStore(deps);
  }, []);

  return (
    <OnboardingStoreContext.Provider value={onboardingStore}>
      <ApprovalStoreContext.Provider value={approvalStore}>
        <InboxStoreContext.Provider value={inboxStore}>
          <VaultStoreContext.Provider value={vaultStore}>
            <ChatStoreContext.Provider value={store}>
              <EventBusContext.Provider value={bus}>{children}</EventBusContext.Provider>
            </ChatStoreContext.Provider>
          </VaultStoreContext.Provider>
        </InboxStoreContext.Provider>
      </ApprovalStoreContext.Provider>
    </OnboardingStoreContext.Provider>
  );
}
