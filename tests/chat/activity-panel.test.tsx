import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { createChatStore, type ChatStoreDeps } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { ActivityPanel } from '@/components/chat/activity-panel';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { StoreApi } from 'zustand/vanilla';
import type { ChatStoreState } from '@/stores/chat-store';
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

function renderWithStore(ui: React.ReactElement, store: StoreApi<ChatStoreState>) {
  return render(
    <ChatStoreContext.Provider value={store}>{ui}</ChatStoreContext.Provider>,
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
        makeRuntimeEvent('tool.completed', { toolId: 't1', result: null, duration: 120 }),
      ],
    });

    renderWithStore(<ActivityPanel />, store);

    expect(screen.getByText('Thinking')).toBeInTheDocument();
    expect(screen.getByText('search')).toBeInTheDocument();
    expect(screen.getByText('Tool completed')).toBeInTheDocument();
  });
});
