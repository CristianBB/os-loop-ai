import React from 'react';
import { createChatStore } from '@/stores/chat-store';
import { ChatStoreContext, EventBusContext } from '@/stores/chat-store-context';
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

  return (
    <ChatStoreContext.Provider value={store}>
      <EventBusContext.Provider value={bus}>{children}</EventBusContext.Provider>
    </ChatStoreContext.Provider>
  );
}
