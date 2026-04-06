'use client';

import { useEffect } from 'react';
import { useChatStoreApi, useEventBus } from '@/stores/chat-store-context';
import { useAgentDocumentStoreApi } from '@/stores/agent-document-store-context';
import { useSkillStoreApi } from '@/stores/skill-store-context';
import { useApprovalStoreApi } from '@/stores/approval-store-context';
import { useVaultStoreApi } from '@/stores/vault-store-context';
import type { RuntimeEvent, UUIDv7 } from '@/types';

export function useRuntimeEvents(): void {
  const store = useChatStoreApi();
  const agentDocStore = useAgentDocumentStoreApi();
  const skillStore = useSkillStoreApi();
  const approvalStore = useApprovalStoreApi();
  const vaultStore = useVaultStoreApi();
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

      // Cross-cutting events: these affect global UI state regardless of which
      // run produced them (the runId may not match activeRunId).
      switch (event.type) {
        case 'document.changed':
          void agentDocStore.getState().loadAll();
          return;

        case 'skill.generate.completed':
        case 'skill.install.completed':
          void skillStore.getState().loadPackages();
          void skillStore.getState().loadInstalledRecords();
          return;

        case 'skill.setup.required':
          // Push to activity panel so user sees the setup card
          store.getState().pushEvent(event);
          void vaultStore.getState().loadBindings();
          // Queue an inline setup card for the next assistant message reload
          store.getState().queueSetupReferenceBlock({
            type: 'skill_setup_reference',
            skillId: event.payload.skillId,
            skillName: event.payload.skillName,
            requiredBindings: event.payload.requiredBindings,
            oauthProviders: event.payload.oauthProviders,
          });
          return;

        case 'approval.requested':
          // Push to activity panel
          store.getState().pushEvent(event);
          // Queue inline approval card for the chat message flow
          store.getState().queueApprovalReferenceBlock({
            type: 'approval_reference',
            requestId: (event.payload as { requestId: string }).requestId,
            runId: event.runId,
            action: (event.payload as { action: string }).action,
            reason: (event.payload as { reason: string }).reason,
            options: (event.payload as { options: string[] }).options,
            gatedAction: (event.payload as { gatedAction?: Record<string, unknown> }).gatedAction,
          });
          // Drain the queued block onto the latest assistant message
          void store.getState().reloadActiveSessionHistory();
          void approvalStore.getState().loadPendingApprovals();
          return;

        case 'approval.created':
        case 'approval.resolved':
        case 'approval.consumed':
          void approvalStore.getState().loadPendingApprovals();
          return;
      }

      // Session-scoped events: only process if they belong to the active run.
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
      }

      // Delta events are already rendered in the chat view via appendDelta;
      // showing them in the activity panel duplicates content.
      if (event.type !== 'assistant.message.delta') {
        state.pushEvent(event);
      }
    });

    return unsubscribe;
  }, [store, agentDocStore, skillStore, approvalStore, vaultStore, eventBus]);
}
