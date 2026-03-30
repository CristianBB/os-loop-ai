import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { createChatStore, type ChatStoreDeps } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { ApprovalStoreContext } from '@/stores/approval-store-context';
import { ActivityPanel } from '@/components/chat/activity-panel';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { ChatStoreState } from '@/stores/chat-store';
import type { ApprovalStoreState } from '@/stores/approval-store';
import type { UUIDv7 } from '@/types';
import {
  makeRuntimeEvent,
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

function createStubApprovalStore(): StoreApi<ApprovalStoreState> {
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

function renderWithStore(ui: React.ReactElement, store: StoreApi<ChatStoreState>) {
  const approvalStore = createStubApprovalStore();
  return render(
    <ApprovalStoreContext.Provider value={approvalStore}>
      <ChatStoreContext.Provider value={store}>{ui}</ChatStoreContext.Provider>
    </ApprovalStoreContext.Provider>,
  );
}

describe('ActivityPanel', () => {
  let store: StoreApi<ChatStoreState>;

  beforeEach(() => {
    store = createChatStore(createDeps());
  });

  it('shows "No active run" when idle', () => {
    renderWithStore(<ActivityPanel />, store);
    expect(screen.getByText('No active run')).toBeInTheDocument();
  });

  it('shows event cards during run', () => {
    store.setState({
      runStatus: 'running',
      activeEvents: [
        makeRuntimeEvent('thinking.started', {}),
        makeRuntimeEvent('tool.started', { toolId: 't1', toolName: 'search', args: {} }),
        makeRuntimeEvent('tool.completed', { toolId: 't1', toolName: 'search', result: null, duration: 120 }),
      ],
    });

    renderWithStore(<ActivityPanel />, store);

    expect(screen.getByText('Thinking')).toBeInTheDocument();
    expect(screen.getAllByText('search')).toHaveLength(2); // tool.started + tool.completed both show 'search'
  });

  it('auto-scrolls to bottom when new events are added', () => {
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    store.setState({
      runStatus: 'running',
      activeEvents: [
        makeRuntimeEvent('thinking.started', {}),
      ],
    });

    const { rerender } = renderWithStore(<ActivityPanel />, store);

    // Add more events
    store.setState({
      activeEvents: [
        makeRuntimeEvent('thinking.started', {}),
        makeRuntimeEvent('tool.started', { toolId: 't1', toolName: 'search', args: {} }),
      ],
    });

    const approvalStore = createStubApprovalStore();
    rerender(
      <ApprovalStoreContext.Provider value={approvalStore}>
        <ChatStoreContext.Provider value={store}>
          <ActivityPanel />
        </ChatStoreContext.Provider>
      </ApprovalStoreContext.Provider>,
    );

    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth' });
  });
});
