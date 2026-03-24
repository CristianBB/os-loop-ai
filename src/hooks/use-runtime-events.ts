'use client';

import { useEffect } from 'react';
import { useChatStoreApi, useEventBus } from '@/stores/chat-store-context';
import { useAgentDocumentStoreApi } from '@/stores/agent-document-store-context';
import { useSkillStoreApi } from '@/stores/skill-store-context';
import { useApprovalStoreApi } from '@/stores/approval-store-context';
import type { RuntimeEvent, UUIDv7 } from '@/types';

export function useRuntimeEvents(): void {
  const store = useChatStoreApi();
  const agentDocStore = useAgentDocumentStoreApi();
  const skillStore = useSkillStoreApi();
  const approvalStore = useApprovalStoreApi();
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
          // Reload history to show the streamed message, but do NOT finalize.
          // The agentic loop may still be executing tools and calling the LLM again.
          // Only run.completed / run.failed should transition runStatus.
          void state.reloadActiveSessionHistory();
          break;

        case 'run.completed':
          state.reloadActiveSessionHistory().then(() => {
            state.finalizeRun(event.payload.summary);
          });
          void state.maybeAutoTitleActiveSession();
          break;

        case 'run.failed':
          state.failRun(event.payload.error);
          break;

        case 'document.changed':
          // Reload agent documents so the UI reflects changes made by the runtime
          void agentDocStore.getState().loadAll();
          break;

        case 'skill.generate.completed':
        case 'skill.install.completed':
          // Reload skill store so the Skills page reflects skills created/installed by the runtime
          void skillStore.getState().loadDrafts();
          void skillStore.getState().loadPackages();
          void skillStore.getState().loadInstalledRecords();
          break;

        case 'approval.created':
        case 'approval.resolved':
          // Reload approval store so the UI reflects approvals created/resolved by the runtime
          void approvalStore.getState().loadPendingApprovals();
          break;
      }

      // Delta events are already rendered in the chat view via appendDelta;
      // showing them in the activity panel duplicates content.
      if (event.type !== 'assistant.message.delta') {
        state.pushEvent(event);
      }
    });

    return unsubscribe;
  }, [store, agentDocStore, skillStore, approvalStore, eventBus]);
}
