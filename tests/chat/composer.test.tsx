import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { createChatStore, type ChatStoreDeps } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { Composer } from '@/components/chat/composer';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { StoreApi } from 'zustand/vanilla';
import type { ChatStoreState } from '@/stores/chat-store';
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

function renderWithStore(ui: React.ReactElement, store: StoreApi<ChatStoreState>) {
  return render(
    <ChatStoreContext.Provider value={store}>{ui}</ChatStoreContext.Provider>,
  );
}

describe('Composer', () => {
  let deps: ChatStoreDeps;
  let store: StoreApi<ChatStoreState>;

  beforeEach(() => {
    deps = createDeps();
    store = createChatStore(deps);
  });

  it('submitting sends message via store', async () => {
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    const sendSpy = vi.spyOn(store.getState(), 'sendMessage');

    renderWithStore(<Composer />, store);

    const user = userEvent.setup();
    const textarea = screen.getByLabelText('Message input');
    await user.type(textarea, 'Hello');
    await user.click(screen.getByLabelText('Send message'));

    expect(sendSpy).toHaveBeenCalledWith('Hello');
  });

  it('empty input does not send', async () => {
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    const sendSpy = vi.spyOn(store.getState(), 'sendMessage');

    renderWithStore(<Composer />, store);

    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Send message'));

    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('input stays enabled during run but send button is disabled', async () => {
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    await store.getState().sendMessage('Test');

    renderWithStore(<Composer />, store);

    expect(screen.getByLabelText('Message input')).toBeEnabled();
    expect(screen.getByLabelText('Send message')).toBeDisabled();
  });

  it('send via Enter is blocked during run', async () => {
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    await store.getState().sendMessage('Initial');
    const sendSpy = vi.spyOn(store.getState(), 'sendMessage');
    sendSpy.mockClear();

    renderWithStore(<Composer />, store);

    const user = userEvent.setup();
    const textarea = screen.getByLabelText('Message input');
    await user.type(textarea, 'Hello');
    await user.keyboard('{Enter}');

    expect(sendSpy).not.toHaveBeenCalled();
  });
});
