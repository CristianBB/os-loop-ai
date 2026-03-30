import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { createChatStore, type ChatStoreDeps } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { RunRuntimeManagerContext } from '@/stores/run-runtime-manager-context';
import { ChatView } from '@/components/chat/chat-view';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunRuntimeManager } from '@/lib/runtime/run-runtime-manager';
import type { StoreApi } from 'zustand/vanilla';
import type { ChatStoreState } from '@/stores/chat-store';
import {
  makeSession,
  makeMessage,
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

const noopManager: RunRuntimeManager = {
  async startRun() { return '' as import('@/types').UUIDv7; },
  async resumeRun() { return '' as import('@/types').UUIDv7; },
  async retryRun() { return '' as import('@/types').UUIDv7; },
  getActiveRun() { return null; },
  getActiveRunById() { return null; },
  getAllActiveRuns() { return []; },
  async cancelRun() {},
  subscribeToRunChanges() { return () => {}; },
  replayBufferedEvents() { return []; },
  dispose() {},
};

function renderWithStore(ui: React.ReactElement, store: StoreApi<ChatStoreState>) {
  return render(
    <RunRuntimeManagerContext.Provider value={noopManager}>
      <ChatStoreContext.Provider value={store}>{ui}</ChatStoreContext.Provider>
    </RunRuntimeManagerContext.Provider>,
  );
}

describe('ChatView', () => {
  let deps: ChatStoreDeps;
  let store: StoreApi<ChatStoreState>;

  beforeEach(() => {
    deps = createDeps();
    store = createChatStore(deps);
  });

  it('renders message history', async () => {
    const session = makeSession();
    await deps.sessionRepo.put(session);
    const m1 = makeMessage({ sessionId: session.id, contentBlocks: [{ type: 'text', text: 'Hi' }] });
    const m2 = makeMessage({ sessionId: session.id, role: 'assistant', contentBlocks: [{ type: 'text', text: 'Hello!' }] });
    const m3 = makeMessage({ sessionId: session.id, contentBlocks: [{ type: 'text', text: 'How are you?' }] });
    await deps.messageRepo.put(m1);
    await deps.messageRepo.put(m2);
    await deps.messageRepo.put(m3);
    await store.getState().switchChat(session.id);

    renderWithStore(<ChatView />, store);

    expect(screen.getByText('Hi')).toBeInTheDocument();
    expect(screen.getByText('Hello!')).toBeInTheDocument();
    expect(screen.getByText('How are you?')).toBeInTheDocument();
  });

  it('user and assistant messages styled differently', async () => {
    const session = makeSession();
    await deps.sessionRepo.put(session);
    const m1 = makeMessage({ sessionId: session.id, contentBlocks: [{ type: 'text', text: 'User msg' }] });
    const m2 = makeMessage({ sessionId: session.id, role: 'assistant', contentBlocks: [{ type: 'text', text: 'Bot msg' }] });
    await deps.messageRepo.put(m1);
    await deps.messageRepo.put(m2);
    await store.getState().switchChat(session.id);

    renderWithStore(<ChatView />, store);

    const userBubble = screen.getByText('User msg').closest('[data-role]');
    const assistantBubble = screen.getByText('Bot msg').closest('[data-role]');
    expect(userBubble).toHaveAttribute('data-role', 'user');
    expect(assistantBubble).toHaveAttribute('data-role', 'assistant');
  });

  it('streaming message shows pending text', async () => {
    const session = makeSession();
    await deps.sessionRepo.put(session);
    await store.getState().switchChat(session.id);
    store.setState({ pendingAssistantText: 'Thinking about...', runStatus: 'running' });

    renderWithStore(<ChatView />, store);

    expect(screen.getByText('Thinking about...')).toBeInTheDocument();
  });

  it('error state displayed when run fails', async () => {
    const session = makeSession();
    await deps.sessionRepo.put(session);
    await store.getState().switchChat(session.id);
    store.setState({ runStatus: 'failed', runError: 'Something broke' });

    renderWithStore(<ChatView />, store);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Something broke');
  });
});
