'use client';

import { useEffect } from 'react';
import { useChatStoreApi, useEventBus } from '@/stores/chat-store-context';
import type { RuntimeEvent } from '@/types';

export function useRuntimeEvents(): void {
  const store = useChatStoreApi();
  const eventBus = useEventBus();

  useEffect(() => {
    const unsubscribe = eventBus.subscribeAll((event: RuntimeEvent) => {
      const state = store.getState();

      switch (event.type) {
        case 'run.created':
          store.setState({
            runStatus: 'running',
            activeRunId: event.runId,
            runError: null,
            activeEvents: [],
          });
          break;

        case 'assistant.message.delta':
          state.appendDelta(event.payload.content);
          break;

        case 'assistant.message.completed':
          state.finalizeRun(event.payload.finalContent);
          break;

        case 'run.completed':
          state.finalizeRun(event.payload.summary);
          break;

        case 'run.failed':
          state.failRun(event.payload.error);
          break;
      }

      state.pushEvent(event);
    });

    return unsubscribe;
  }, [store, eventBus]);
}
