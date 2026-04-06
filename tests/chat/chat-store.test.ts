import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createChatStore } from '@/stores/chat-store';
import type { ChatStoreDeps, InterruptedRunInfo } from '@/stores/chat-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import type { RunRuntimeManager } from '@/lib/runtime/run-runtime-manager';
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
        async resumeFromCheckpoint() {},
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

  // ─── Hardening: interrupted run deduplication ───

  it('setAllInterruptedRuns keeps only the most recent run per session', () => {
    const store = createChatStore(deps);
    const sessionA = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;

    const olderRun: InterruptedRunInfo = {
      runId: '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7,
      sessionId: sessionA,
      classification: { kind: 'retryable', lastUserMessageText: 'Old', lastUserMessageId: '01942e8f-8e3a-7000-8000-000000000301' as UUIDv7 },
      lastUserMessagePreview: 'Old message',
      interruptedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      toolCallsExecuted: 1,
    };

    const newerRun: InterruptedRunInfo = {
      runId: '01942e8f-8e3a-7000-8000-000000000202' as UUIDv7,
      sessionId: sessionA,
      classification: { kind: 'resumable', checkpointId: '01942e8f-8e3a-7000-8000-000000000400' as UUIDv7, checkpointPhase: 'pre_llm_call', iteration: 3 },
      lastUserMessagePreview: 'New message',
      interruptedAt: '2025-01-15T11:00:00.000Z' as IsoDateString,
      toolCallsExecuted: 5,
    };

    // Pass older first, then newer — the newer one should win
    store.getState().setAllInterruptedRuns([olderRun, newerRun]);
    expect(store.getState().interruptedRunsBySession[sessionA].runId).toBe(newerRun.runId);

    // Also test reverse order — the newer one should still win
    store.getState().setAllInterruptedRuns([newerRun, olderRun]);
    expect(store.getState().interruptedRunsBySession[sessionA].runId).toBe(newerRun.runId);
  });

  it('switchChat loads interrupted run info from session map', async () => {
    const store = createChatStore(deps);
    const session = makeSession();
    await deps.sessionRepo.put(session);

    const interruptedRun: InterruptedRunInfo = {
      runId: '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7,
      sessionId: session.id,
      classification: { kind: 'resumable', checkpointId: '01942e8f-8e3a-7000-8000-000000000400' as UUIDv7, checkpointPhase: 'pre_llm_call', iteration: 2 },
      lastUserMessagePreview: 'Hello',
      interruptedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      toolCallsExecuted: 3,
    };

    store.getState().setAllInterruptedRuns([interruptedRun]);

    // Initially no active interrupted run
    expect(store.getState().interruptedRunInfo).toBeNull();

    // Switching to the session loads the interrupted run
    await store.getState().switchChat(session.id);
    expect(store.getState().interruptedRunInfo).toEqual(interruptedRun);
  });

  it('switchChat does not show interrupted run for a different session', async () => {
    const store = createChatStore(deps);
    const session = makeSession();
    await deps.sessionRepo.put(session);

    const otherSession = '01942e8f-8e3a-7000-8000-000000000999' as UUIDv7;
    const interruptedRun: InterruptedRunInfo = {
      runId: '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7,
      sessionId: otherSession,
      classification: { kind: 'retryable', lastUserMessageText: 'Hello', lastUserMessageId: '01942e8f-8e3a-7000-8000-000000000301' as UUIDv7 },
      lastUserMessagePreview: 'Hello',
      interruptedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      toolCallsExecuted: 0,
    };

    store.getState().setAllInterruptedRuns([interruptedRun]);
    await store.getState().switchChat(session.id);

    // Should NOT show the interrupted run for a different session
    expect(store.getState().interruptedRunInfo).toBeNull();
  });

  it('dismissInterruptedRun removes entry from session map and resets state', () => {
    const store = createChatStore(deps);
    const sessionA = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;

    const run: InterruptedRunInfo = {
      runId: '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7,
      sessionId: sessionA,
      classification: { kind: 'unrecoverable', reason: 'No data' },
      lastUserMessagePreview: null,
      interruptedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      toolCallsExecuted: 0,
    };

    store.getState().setAllInterruptedRuns([run]);
    store.getState().setInterruptedRunInfo(run);

    expect(store.getState().interruptedRunInfo).not.toBeNull();
    expect(store.getState().interruptedRunsBySession[sessionA]).toBeDefined();

    store.getState().dismissInterruptedRun();

    expect(store.getState().interruptedRunInfo).toBeNull();
    expect(store.getState().interruptedRunsBySession[sessionA]).toBeUndefined();
    expect(store.getState().runStatus).toBe('idle');
  });

  // ─── cancelActiveRun ───

  it('cancelActiveRun calls runRuntimeManager.cancelRun and resets to idle', async () => {
    const cancelRun = vi.fn(async () => undefined);
    const mockRunRuntimeManager: RunRuntimeManager = {
      startRun: vi.fn(async () => 'run-001' as UUIDv7),
      resumeRun: vi.fn(async () => 'run-001' as UUIDv7),
      retryRun: vi.fn(async () => 'run-001' as UUIDv7),
      getActiveRun: vi.fn(() => null),
      getActiveRunById: vi.fn(() => null),
      getAllActiveRuns: vi.fn(() => []),
      cancelRun,
      subscribeToRunChanges: vi.fn(() => () => {}),
      replayBufferedEvents: vi.fn(() => []),
      dispose: vi.fn(),
    };

    const store = createChatStore(createDeps({ runRuntimeManager: mockRunRuntimeManager }));
    const sessionId = await store.getState().createChat();
    await store.getState().switchChat(sessionId);
    await store.getState().sendMessage('Test');

    expect(store.getState().runStatus).toBe('running');

    // Simulate the run manager having assigned a run ID
    store.setState({ activeRunId: 'run-001' as UUIDv7 });

    await store.getState().cancelActiveRun();

    expect(cancelRun).toHaveBeenCalledWith('run-001');
    expect(store.getState().runStatus).toBe('idle');
    expect(store.getState().activeRunId).toBeNull();
    expect(store.getState().runError).toBeNull();
    expect(store.getState().pendingAssistantText).toBe('');
  });

  it('cancelActiveRun does nothing when no active run', async () => {
    const store = createChatStore(deps);
    await store.getState().createChat();

    await store.getState().cancelActiveRun();
    expect(store.getState().runStatus).toBe('idle');
  });
});
