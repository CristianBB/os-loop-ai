import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { createChatStore, type ChatStoreDeps, type ChatStoreState } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { EventBusContext } from '@/stores/chat-store-context';
import { AgentDocumentStoreContext } from '@/stores/agent-document-store-context';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { ApprovalStoreContext } from '@/stores/approval-store-context';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { createVaultStore, type VaultStoreDeps } from '@/stores/vault-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { useRuntimeEvents } from '@/hooks/use-runtime-events';
import type { StoreApi } from 'zustand/vanilla';
import { createStore } from 'zustand/vanilla';
import type { UUIDv7, IsoDateString } from '@/types';
import type { AgentDocumentStoreState } from '@/stores/agent-document-store';
import type { SkillStoreState } from '@/stores/skill-store';
import type { ApprovalStoreState } from '@/stores/approval-store';
import {
  makeIdGen,
  makeTsGen,
  AGENT_ID,
  StubConversationSessionRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
} from './chat-test-helpers';

function createDeps(): ChatStoreDeps {
  return {
    sessionRepo: new StubConversationSessionRepository(),
    messageRepo: new StubConversationMessageRepository(),
    checkpointRepo: new StubCheckpointSummaryRepository(),
    eventBus: createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() }),
    agentId: AGENT_ID,
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  };
}

function makeStubAgentDocumentStore(): StoreApi<AgentDocumentStoreState> {
  return createStore<AgentDocumentStoreState>()(() => ({
    profile: null,
    identity: null,
    soul: null,
    userModel: null,
    policySet: null,
    loading: false,
    saving: false,
    error: null,
    loadAll: async () => {},
    updateProfile: async () => {},
    updateIdentity: async () => {},
    updateSoul: async () => {},
    updateUserModel: async () => {},
    updatePolicySet: async () => {},
  }));
}

function makeStubSkillStore(): StoreApi<SkillStoreState> {
  return createStore<SkillStoreState>()(() => ({
    detailMode: 'none',
    packages: [],
    installedRecords: [],
    families: [],
    selectedFamilyDetail: null,
    activeDefinitionId: null,
    familiesLoading: false,
    activeSkillId: null,
    validationResult: null,
    validationLoading: false,
    executionResult: null,
    executionLoading: false,
    repositorySources: [],
    repositorySourcesLoading: false,
    marketplaceSearchResults: null,
    selectedMarketplaceSkillRef: null,
    marketplaceInstallPlan: null,
    marketplaceDetailLoading: false,
    marketplaceSearchLoading: false,
    marketplaceInstallLoading: false,
    error: null,
    packageConfigErrors: [],
    loadPackages: async () => {},
    loadInstalledRecords: async () => {},
    loadRepositorySources: async () => {},
    addRepositorySource: async () => {},
    removeRepositorySource: async () => {},
    enableRepositorySource: async () => {},
    disableRepositorySource: async () => {},
    createDraft: async () => { throw new Error('stub'); },
    updateDraft: async () => {},
    deleteDraft: async () => {},
    selectSkill: () => {},
    selectMarketplaceSkill: () => {},
    validateDraft: () => {},
    clearValidation: () => {},
    executeDraft: async () => {},
    activateDraft: async () => {},
    deleteSkill: async () => {},
    disableSkill: async () => {},
    enableSkill: async () => {},
    exportSkill: async () => '',
    importSkill: async () => {},
    searchMarketplace: async () => {},
    loadMarketplaceSkillDetails: async () => {},
    installMarketplaceSkill: async () => {},
    forkSkill: async () => {},
    savePackageConfig: async () => {},
    authorizeOAuth: async () => {},
    loadFamilies: async () => {},
    loadFamilyDetail: async () => {},
    selectFamily: () => {},
    createDraftV2: async () => {},
    activateDraftV2: async () => {},
    disableInstance: async () => {},
    enableInstance: async () => {},
    switchInstanceVersion: async () => { throw new Error('stub'); },
    updateInstanceConfig: async () => {},
    exportSkillV2: async () => '',
    importSkillV2: async () => {},
  }));
}

function makeStubApprovalStore(): StoreApi<ApprovalStoreState> {
  return createStore<ApprovalStoreState>()(() => ({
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

function makeStubVaultStore() {
  const noopRepo = { get: async () => undefined, getAll: async () => [], put: async (x: { id: string }) => x.id, bulkPut: async (items: Array<{ id: string }>) => items.map((i) => i.id), delete: async () => {}, count: async () => 0, clear: async () => {} };
  const deps: VaultStoreDeps = {
    secretRepo: { ...noopRepo, getByName: async () => undefined } as VaultStoreDeps['secretRepo'],
    bindingRepo: { ...noopRepo, getBySecretId: async () => [], getByTarget: async () => [], getActive: async () => [] } as VaultStoreDeps['bindingRepo'],
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  };
  return createVaultStore(deps);
}

function makeWrapper(store: StoreApi<ChatStoreState>, bus: RuntimeEventBus) {
  const agentDocStore = makeStubAgentDocumentStore();
  const skillStoreInstance = makeStubSkillStore();
  const approvalStoreInstance = makeStubApprovalStore();
  const vaultStoreInstance = makeStubVaultStore();
  return ({ children }: { children: React.ReactNode }) =>
    createElement(
      AgentDocumentStoreContext.Provider,
      { value: agentDocStore },
      createElement(
        SkillStoreContext.Provider,
        { value: skillStoreInstance },
        createElement(
          ApprovalStoreContext.Provider,
          { value: approvalStoreInstance },
          createElement(
            VaultStoreContext.Provider,
            { value: vaultStoreInstance },
            createElement(
              ChatStoreContext.Provider,
              { value: store },
              createElement(EventBusContext.Provider, { value: bus }, children),
            ),
          ),
        ),
      ),
    );
}

describe('useRuntimeEvents', () => {
  let deps: ChatStoreDeps;
  let store: StoreApi<ChatStoreState>;
  let bus: RuntimeEventBus;
  let idGen: () => UUIDv7;

  beforeEach(() => {
    deps = createDeps();
    idGen = makeIdGen();
    bus = createRuntimeEventBus({ idGen, tsGen: makeTsGen() });
    store = createChatStore({ ...deps, eventBus: bus });
  });

  it('subscribes to event bus on mount', async () => {
    renderHook(() => useRuntimeEvents(), { wrapper: makeWrapper(store, bus) });
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    const runId = '01942e8f-8e3a-7000-8000-000000000049' as UUIDv7;

    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:29:59.000Z' as IsoDateString,
      type: 'run.created',
      payload: { sessionId, trigger: 'user_message' },
    });

    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'tool.started',
      payload: { toolId: 't1', toolName: 'search', args: {} },
    });

    expect(store.getState().activeEvents).toHaveLength(2);
    expect(store.getState().activeEvents[1].type).toBe('tool.started');
  });

  it('unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => useRuntimeEvents(), {
      wrapper: makeWrapper(store, bus),
    });

    unmount();

    bus.emit({
      eventId: idGen(),
      runId: '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'tool.started',
      payload: { toolId: 't2', toolName: 'calc', args: {} },
    });

    expect(store.getState().activeEvents).toHaveLength(0);
  });

  it('dispatches delta events to appendDelta', async () => {
    renderHook(() => useRuntimeEvents(), { wrapper: makeWrapper(store, bus) });
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    const runId = '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7;

    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:29:59.000Z' as IsoDateString,
      type: 'run.created',
      payload: { sessionId, trigger: 'user_message' },
    });

    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'assistant.message.delta',
      payload: { messageId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7, content: 'Hello' },
    });

    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:30:01.000Z' as IsoDateString,
      type: 'assistant.message.delta',
      payload: { messageId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7, content: ' world' },
    });

    expect(store.getState().pendingAssistantText).toBe('Hello world');

    // Delta events should NOT appear in activeEvents (they duplicate chat content)
    const deltaEvents = store.getState().activeEvents.filter((e) => e.type === 'assistant.message.delta');
    expect(deltaEvents).toHaveLength(0);
  });

  it('clears pendingAssistantText when assistant.message.completed triggers reload', async () => {
    renderHook(() => useRuntimeEvents(), { wrapper: makeWrapper(store, bus) });
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    const runId = '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7;

    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:29:59.000Z' as IsoDateString,
      type: 'run.created',
      payload: { sessionId, trigger: 'user_message' },
    });

    // Simulate streaming deltas
    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'assistant.message.delta',
      payload: { messageId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7, content: 'Streamed text' },
    });

    expect(store.getState().pendingAssistantText).toBe('Streamed text');

    // Simulate message completed — triggers reloadActiveSessionHistory
    bus.emit({
      eventId: idGen(),
      runId,
      timestamp: '2025-01-15T10:30:01.000Z' as IsoDateString,
      type: 'assistant.message.completed',
      payload: { messageId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7, finalContent: 'Streamed text' },
    });

    // Wait for the async reload to complete
    await new Promise((resolve) => setTimeout(resolve, 50));

    // pendingAssistantText should be cleared after reload
    expect(store.getState().pendingAssistantText).toBe('');
  });

  it('ignores run events for non-active sessions', async () => {
    renderHook(() => useRuntimeEvents(), { wrapper: makeWrapper(store, bus) });
    const activeSessionId = await store.getState().createChat();
    await store.getState().switchChat(activeSessionId);

    bus.emit({
      eventId: idGen(),
      runId: '01942e8f-8e3a-7000-8000-000000000071' as UUIDv7,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'run.created',
      payload: {
        sessionId: '01942e8f-8e3a-7000-8000-000000000099',
        trigger: 'user_message',
      },
    });

    bus.emit({
      eventId: idGen(),
      runId: '01942e8f-8e3a-7000-8000-000000000071' as UUIDv7,
      timestamp: '2025-01-15T10:30:01.000Z' as IsoDateString,
      type: 'tool.started',
      payload: { toolId: 't3', toolName: 'search', args: {} },
    });

    expect(store.getState().activeRunId).toBeNull();
    expect(store.getState().activeEvents).toHaveLength(0);
  });

  it('collects only events for the active run', async () => {
    renderHook(() => useRuntimeEvents(), { wrapper: makeWrapper(store, bus) });
    const activeSessionId = await store.getState().createChat();
    await store.getState().switchChat(activeSessionId);

    const activeRunId = '01942e8f-8e3a-7000-8000-000000000081' as UUIDv7;
    const otherRunId = '01942e8f-8e3a-7000-8000-000000000082' as UUIDv7;

    bus.emit({
      eventId: idGen(),
      runId: activeRunId,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'run.created',
      payload: { sessionId: activeSessionId, trigger: 'user_message' },
    });

    bus.emit({
      eventId: idGen(),
      runId: otherRunId,
      timestamp: '2025-01-15T10:30:01.000Z' as IsoDateString,
      type: 'tool.started',
      payload: { toolId: 'other', toolName: 'other', args: {} },
    });

    bus.emit({
      eventId: idGen(),
      runId: activeRunId,
      timestamp: '2025-01-15T10:30:02.000Z' as IsoDateString,
      type: 'tool.started',
      payload: { toolId: 'active', toolName: 'active', args: {} },
    });

    const events = store.getState().activeEvents;
    expect(events).toHaveLength(2);
    expect(events[0].type).toBe('run.created');
    expect(events[1].type).toBe('tool.started');
    expect(events[1].runId).toBe(activeRunId);
  });
});
