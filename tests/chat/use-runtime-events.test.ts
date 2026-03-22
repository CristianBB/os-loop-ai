import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { createChatStore, type ChatStoreDeps, type ChatStoreState } from '@/stores/chat-store';
import { ChatStoreContext } from '@/stores/chat-store-context';
import { EventBusContext } from '@/stores/chat-store-context';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { useRuntimeEvents } from '@/hooks/use-runtime-events';
import type { StoreApi } from 'zustand/vanilla';
import type { UUIDv7, IsoDateString } from '@/types';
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

function makeWrapper(store: StoreApi<ChatStoreState>, bus: RuntimeEventBus) {
  return ({ children }: { children: React.ReactNode }) =>
    createElement(
      ChatStoreContext.Provider,
      { value: store },
      createElement(EventBusContext.Provider, { value: bus }, children),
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

  it('subscribes to event bus on mount', () => {
    renderHook(() => useRuntimeEvents(), { wrapper: makeWrapper(store, bus) });

    bus.emit({
      eventId: idGen(),
      runId: '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'tool.started',
      payload: { toolId: 't1', toolName: 'search', args: {} },
    });

    expect(store.getState().activeEvents).toHaveLength(1);
    expect(store.getState().activeEvents[0].type).toBe('tool.started');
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

  it('dispatches delta events to appendDelta', () => {
    renderHook(() => useRuntimeEvents(), { wrapper: makeWrapper(store, bus) });

    bus.emit({
      eventId: idGen(),
      runId: '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7,
      timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
      type: 'assistant.message.delta',
      payload: { messageId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7, content: 'Hello' },
    });

    bus.emit({
      eventId: idGen(),
      runId: '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7,
      timestamp: '2025-01-15T10:30:01.000Z' as IsoDateString,
      type: 'assistant.message.delta',
      payload: { messageId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7, content: ' world' },
    });

    expect(store.getState().pendingAssistantText).toBe('Hello world');
  });
});
