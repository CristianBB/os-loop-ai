'use client';

import { useEffect, useRef } from 'react';
import { useChatStoreApi } from '@/stores/chat-store-context';
import { useRunRuntimeManager } from '@/stores/run-runtime-manager-context';

/**
 * Watches for active-session changes and reattaches to running runs.
 *
 * When the user navigates away from a chat that has an active run and then
 * comes back, this hook reconstructs `pendingAssistantText` and `activeEvents`
 * from the RunRuntimeManager's in-memory event buffer.
 *
 * It also forwards new events that arrive while the user is viewing the session.
 */
export function useRunReattachment(): void {
  const chatStore = useChatStoreApi();
  const manager = useRunRuntimeManager();
  const prevSessionRef = useRef<string | null>(null);

  useEffect(() => {
    // Subscribe to run lifecycle changes from the manager
    const unsubRunChanges = manager.subscribeToRunChanges((sessionId, handle) => {
      const state = chatStore.getState();

      // Only care about the session the user is currently viewing
      if (sessionId !== state.activeSessionId) return;

      if (handle === null) {
        // Run ended — the useRuntimeEvents hook handles finalization via events
        return;
      }

      // If the store doesn't have this run as active yet, reattach
      if (state.activeRunId !== handle.runId && handle.runId) {
        state.reattachToRun(handle);
      }
    });

    // Also watch for activeSessionId changes to detect when the user
    // navigates back to a session that has an active run.
    const unsubStore = chatStore.subscribe((state) => {
      const sessionId = state.activeSessionId;
      if (sessionId === prevSessionRef.current) return;
      prevSessionRef.current = sessionId;

      if (!sessionId) return;

      const handle = manager.getActiveRun(sessionId);
      if (handle && handle.runId && state.activeRunId !== handle.runId) {
        state.reattachToRun(handle);
      }
    });

    return () => {
      unsubRunChanges();
      unsubStore();
    };
  }, [chatStore, manager]);
}
