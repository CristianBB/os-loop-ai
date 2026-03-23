import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { useRouter } from 'next/navigation';
import { createChatStore, type ChatStoreDeps } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { ConversationList } from '@/components/chat/conversation-list';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { StoreApi } from 'zustand/vanilla';
import type { ChatStoreState } from '@/stores/chat-store';
import {
  makeSession,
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

describe('ConversationList', () => {
  let deps: ChatStoreDeps;
  let store: StoreApi<ChatStoreState>;

  beforeEach(() => {
    deps = createDeps();
    store = createChatStore(deps);
  });

  it('renders session list from store state', async () => {
    const s1 = makeSession({ title: 'First chat' });
    const s2 = makeSession({ title: 'Second chat' });
    await deps.sessionRepo.put(s1);
    await deps.sessionRepo.put(s2);
    await store.getState().loadSessions();

    renderWithStore(<ConversationList />, store);

    const list = screen.getByRole('list');
    expect(within(list).getByText('First chat')).toBeInTheDocument();
    expect(within(list).getByText('Second chat')).toBeInTheDocument();
  });

  it('clicking a session calls switchChat and navigates to home', async () => {
    const s1 = makeSession({ title: 'First' });
    const s2 = makeSession({ title: 'Second' });
    await deps.sessionRepo.put(s1);
    await deps.sessionRepo.put(s2);
    await store.getState().loadSessions();

    renderWithStore(<ConversationList />, store);

    const user = userEvent.setup();
    await user.click(screen.getByText('Second'));

    expect(store.getState().activeSessionId).toBe(s2.id);
    expect(useRouter().push).toHaveBeenCalledWith(`/chat/${s2.id}`);
  });

  it('shows empty state when no sessions', () => {
    renderWithStore(<ConversationList />, store);

    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
  });
});
