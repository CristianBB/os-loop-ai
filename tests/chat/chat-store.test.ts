import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createChatStore } from '@/stores/chat-store';
import type { ChatStoreDeps } from '@/stores/chat-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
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

function createDeps(overrides?: Partial<ChatStoreDeps>): ChatStoreDeps {
  return {
    sessionRepo: new StubConversationSessionRepository(),
    messageRepo: new StubConversationMessageRepository(),
    checkpointRepo: new StubCheckpointSummaryRepository(),
    eventBus: createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() }),
    agentId: AGENT_ID,
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
    ...overrides,
  };
}

describe('ChatStore', () => {
  let deps: ChatStoreDeps;

  beforeEach(() => {
    deps = createDeps();
  });

  it('loadSessions populates sessions from repository', async () => {
    const s1 = makeSession({ title: 'First chat' });
    const s2 = makeSession({ title: 'Second chat' });
    await deps.sessionRepo.put(s1);
    await deps.sessionRepo.put(s2);

    const store = createChatStore(deps);
    await store.getState().loadSessions();

    expect(store.getState().sessions).toHaveLength(2);
  });

  it('createChat creates and activates a new session', async () => {
    const store = createChatStore(deps);
    const id = await store.getState().createChat();

    expect(store.getState().sessions).toHaveLength(1);
    expect(store.getState().activeSessionId).toBe(id);
    expect(store.getState().messages).toEqual([]);
  });

  it('switchChat loads correct message history', async () => {
    const session = makeSession();
    await deps.sessionRepo.put(session);
    const m1 = makeMessage({ sessionId: session.id, contentBlocks: [{ type: 'text', text: 'Hi' }] });
    const m2 = makeMessage({ sessionId: session.id, role: 'assistant', contentBlocks: [{ type: 'text', text: 'Hello!' }] });
    const m3 = makeMessage({ sessionId: session.id, contentBlocks: [{ type: 'text', text: 'How are you?' }] });
    await deps.messageRepo.put(m1);
    await deps.messageRepo.put(m2);
    await deps.messageRepo.put(m3);

    const store = createChatStore(deps);
    await store.getState().switchChat(session.id);

    expect(store.getState().activeSessionId).toBe(session.id);
    expect(store.getState().messages).toHaveLength(3);
    expect(store.getState().runStatus).toBe('idle');
    expect(store.getState().pendingAssistantText).toBe('');
  });

  it('renameChat updates session title in the list', async () => {
    const store = createChatStore(deps);
    const id = await store.getState().createChat();
    await store.getState().renameChat(id, 'My Chat');

    const found = store.getState().sessions.find((s) => s.id === id);
    expect(found?.title).toBe('My Chat');
    expect(found?.titleSource).toBe('manual');
  });

  it('archiveChat removes session from active list', async () => {
    const store = createChatStore(deps);
    const id1 = await store.getState().createChat();
    const id2 = await store.getState().createChat();

    await store.getState().archiveChat(id1);

    const sessions = store.getState().sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0].id).toBe(id2);
  });

  it('sendMessage persists user message and sets running status', async () => {
    const store = createChatStore(deps);
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    await store.getState().sendMessage('Hello world');

    const state = store.getState();
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0].role).toBe('user');
    expect(state.messages[0].contentBlocks[0]).toEqual({ type: 'text', text: 'Hello world' });
    expect(state.runStatus).toBe('running');
  });

  it('sendMessage triggers runtime execution for active session', async () => {
    const run = vi.fn(async () => undefined);
    const store = createChatStore({
      ...deps,
      runtimeRunner: {
        run,
      },
    });
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);

    await store.getState().sendMessage('Hello runtime');

    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith({
      sessionId,
      userMessage: 'Hello runtime',
    });
  });

  it('sendMessage clears activeEvents and pendingAssistantText from previous run', async () => {
    const store = createChatStore(deps);
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);

    // Simulate stale state from a prior run
    store.getState().appendDelta('partial response');
    store.getState().pushEvent({
      eventId: '01942e8f-8e3a-7000-8000-000000000900' as UUIDv7,
      runId: '01942e8f-8e3a-7000-8000-000000000901' as UUIDv7,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'run.created',
      payload: { sessionId, trigger: 'user_message' },
    });
    expect(store.getState().activeEvents).toHaveLength(1);
    expect(store.getState().pendingAssistantText).toBe('partial response');

    await store.getState().sendMessage('New question');

    expect(store.getState().activeEvents).toEqual([]);
    expect(store.getState().pendingAssistantText).toBe('');
  });

  it('appendDelta accumulates pending assistant text', () => {
    const store = createChatStore(deps);
    store.getState().appendDelta('Hello ');
    store.getState().appendDelta('world');

    expect(store.getState().pendingAssistantText).toBe('Hello world');
  });

  it('failRun sets error state without corrupting history', async () => {
    const store = createChatStore(deps);
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    await store.getState().sendMessage('Test');

    store.getState().failRun('Network error');

    const state = store.getState();
    expect(state.runStatus).toBe('failed');
    expect(state.runError).toBe('Network error');
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0].role).toBe('user');
  });
});
