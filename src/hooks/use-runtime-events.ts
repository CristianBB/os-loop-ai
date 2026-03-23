'use client';

import { useEffect } from 'react';
import { useChatStoreApi, useEventBus } from '@/stores/chat-store-context';
import type { RuntimeEvent, UUIDv7 } from '@/types';

export function useRuntimeEvents(): void {
  const store = useChatStoreApi();
  const eventBus = useEventBus();

  useEffect(() => {
    const unsubscribe = eventBus.subscribeAll((event: RuntimeEvent) => {
      const snapshot = store.getState();

      if (event.type === 'run.created') {
        const sessionId = event.payload.sessionId as UUIDv7;
        snapshot.registerRunSession(event.runId, sessionId);

        if (sessionId !== snapshot.activeSessionId) {
          return;
        }

        store.setState({
          runStatus: 'running',
          activeRunId: event.runId,
          runError: null,
          activeEvents: [],
        });
        store.getState().pushEvent(event);
        return;
      }

      const state = store.getState();
      if (!state.activeRunId || event.runId !== state.activeRunId) {
        return;
      }

      switch (event.type) {
        case 'assistant.message.delta':
          state.appendDelta(event.payload.content);
          break;

        case 'assistant.message.completed':
          state.finalizeRun(event.payload.finalContent);
          void state.reloadActiveSessionHistory();
          break;

        case 'run.completed':
          state.finalizeRun(event.payload.summary);
          void state.reloadActiveSessionHistory();
          void state.maybeAutoTitleActiveSession();
          break;

        case 'run.failed':
          state.failRun(event.payload.error);
          break;
      }

      // Delta events are already rendered in the chat view via appendDelta;
      // showing them in the activity panel duplicates content.
      if (event.type !== 'assistant.message.delta') {
        state.pushEvent(event);
      }
    });

    return unsubscribe;
  }, [store, eventBus]);
}
