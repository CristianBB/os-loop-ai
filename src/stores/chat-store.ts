import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  ConversationSession,
  ConversationMessage,
  RuntimeEvent,
  RecoverabilityClassification,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type {
  ConversationSessionRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  createSession,
  listSessions,
  getSessionWithDetails,
  renameSession,
  archiveSession,
} from '@/lib/conversations/session-service';
import { persistUserMessage, appendContentBlock } from '@/lib/conversations/message-service';
import type { SkillSetupReferenceBlock, ApprovalReferenceBlock } from '@/types';
import { maybeGenerateTitle } from '@/lib/conversations/title-service';
import type { ChatRuntimeRunner } from '@/lib/runtime/chat-runtime-runner';
import type { RunRuntimeManager, ActiveRunHandle } from '@/lib/runtime/run-runtime-manager';
import type { CheckpointGarbageCollector } from '@/lib/runtime/checkpoint-garbage-collector';

export interface ChatStoreDeps {
  sessionRepo: ConversationSessionRepository;
  messageRepo: ConversationMessageRepository;
  checkpointRepo: CheckpointSummaryRepository;
  eventBus: RuntimeEventBus;
  runtimeRunner?: ChatRuntimeRunner;
  runRuntimeManager?: RunRuntimeManager;
  checkpointGc?: CheckpointGarbageCollector;
  agentId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface InterruptedRunInfo {
  runId: UUIDv7;
  sessionId: UUIDv7;
  classification: RecoverabilityClassification;
  lastUserMessagePreview: string | null;
  interruptedAt: IsoDateString;
  toolCallsExecuted: number;
}

export interface ChatStoreState {
  sessions: ConversationSession[];
  activeSessionId: UUIDv7 | null;
  messages: ConversationMessage[];
  pendingAssistantText: string;
  runStatus: 'idle' | 'running' | 'completed' | 'failed';
  runError: string | null;
  activeRunId: UUIDv7 | null;
  runSessionById: Record<string, UUIDv7>;
  activeEvents: RuntimeEvent[];
  pendingSetupBlocks: SkillSetupReferenceBlock[];
  pendingApprovalBlocks: ApprovalReferenceBlock[];
  interruptedRunInfo: InterruptedRunInfo | null;
  interruptedRunsBySession: Record<string, InterruptedRunInfo>;

  loadSessions: () => Promise<void>;
  createChat: () => Promise<UUIDv7>;
  switchChat: (sessionId: UUIDv7) => Promise<void>;
  renameChat: (sessionId: UUIDv7, title: string) => Promise<void>;
  archiveChat: (sessionId: UUIDv7) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  reattachToRun: (handle: ActiveRunHandle) => void;
  reloadActiveSessionHistory: () => Promise<void>;
  maybeAutoTitleActiveSession: () => Promise<void>;
  appendDelta: (content: string) => void;
  registerRunSession: (runId: UUIDv7, sessionId: UUIDv7) => void;
  finalizeRun: (summary: string) => void;
  failRun: (error: string) => void;
  pushEvent: (event: RuntimeEvent) => void;
  clearEvents: () => void;
  queueSetupReferenceBlock: (block: SkillSetupReferenceBlock) => void;
  queueApprovalReferenceBlock: (block: ApprovalReferenceBlock) => void;
  setInterruptedRunInfo: (info: InterruptedRunInfo | null) => void;
  setAllInterruptedRuns: (runs: InterruptedRunInfo[]) => void;
  dismissInterruptedRun: () => void;
  cancelActiveRun: () => Promise<void>;
}

export function createChatStore(deps: ChatStoreDeps): StoreApi<ChatStoreState> {
  const { sessionRepo, messageRepo, checkpointRepo, runtimeRunner, runRuntimeManager, checkpointGc, agentId, idGen, tsGen } = deps;
  const MAX_ACTIVE_EVENTS = 120;

  return createStore<ChatStoreState>((set, get) => ({
    sessions: [],
    activeSessionId: null,
    messages: [],
    pendingAssistantText: '',
    runStatus: 'idle',
    runError: null,
    activeRunId: null,
    runSessionById: {},
    activeEvents: [],
    pendingSetupBlocks: [],
    pendingApprovalBlocks: [],
    interruptedRunInfo: null,
    interruptedRunsBySession: {},

    async loadSessions() {
      const sessions = await listSessions(sessionRepo, 'active');
      set({ sessions });
    },

    async createChat() {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      set((state) => ({
        sessions: [session, ...state.sessions],
        activeSessionId: session.id,
        messages: [],
        pendingAssistantText: '',
        runStatus: 'idle' as const,
        runError: null,
        activeRunId: null,
        runSessionById: {},
        activeEvents: [],
        pendingApprovalBlocks: [],
      }));
      return session.id;
    },

    async switchChat(sessionId: UUIDv7) {
      const details = await getSessionWithDetails(
        sessionRepo,
        messageRepo,
        checkpointRepo,
        sessionId,
      );
      const messages = details?.messages ?? [];
      const hasInterrupted = messages.some((m) => m.status === 'interrupted');

      // Check if there's an active run for this session
      const activeHandle = runRuntimeManager?.getActiveRun(sessionId);
      if (activeHandle && activeHandle.runId) {
        set({
          activeSessionId: sessionId,
          messages,
          pendingAssistantText: '',
          runStatus: 'idle' as const,
          runError: null,
          activeRunId: null,
          runSessionById: {},
          activeEvents: [],
          pendingApprovalBlocks: [],
          interruptedRunInfo: null,
        });
        // Reattach to the active run
        get().reattachToRun(activeHandle);
        return;
      }

      // Check if there's an interrupted run for this session from startup recovery
      const sessionInterruptedRun = get().interruptedRunsBySession[sessionId] ?? null;

      set({
        activeSessionId: sessionId,
        messages,
        pendingAssistantText: '',
        runStatus: hasInterrupted ? 'failed' : 'idle',
        runError: hasInterrupted ? 'Previous run was interrupted' : null,
        activeRunId: null,
        runSessionById: {},
        activeEvents: [],
        pendingApprovalBlocks: [],
        interruptedRunInfo: sessionInterruptedRun,
      });
    },

    async renameChat(sessionId: UUIDv7, title: string) {
      const updated = await renameSession(sessionRepo, sessionId, title, tsGen);
      set((state) => ({
        sessions: state.sessions.map((s) => (s.id === sessionId ? updated : s)),
      }));
    },

    async archiveChat(sessionId: UUIDv7) {
      await archiveSession(sessionRepo, sessionId, tsGen);
      const sessions = await listSessions(sessionRepo, 'active');
      const state = get();
      const newState: Partial<ChatStoreState> = { sessions };
      if (state.activeSessionId === sessionId) {
        newState.activeSessionId = null;
        newState.messages = [];
        newState.pendingAssistantText = '';
        newState.runStatus = 'idle';
        newState.runError = null;
        newState.activeRunId = null;
        newState.runSessionById = {};
        newState.activeEvents = [];
        newState.pendingApprovalBlocks = [];
      }
      set(newState);
    },

    async sendMessage(text: string) {
      const { activeSessionId } = get();
      if (!activeSessionId) return;

      const msg = await persistUserMessage(
        messageRepo,
        sessionRepo,
        activeSessionId,
        [{ type: 'text', text }],
        idGen,
        tsGen,
      );

      set((state) => ({
        messages: [...state.messages, msg],
        runStatus: 'running' as const,
        runError: null,
        activeEvents: [],
        pendingAssistantText: '',
        interruptedRunInfo: null,
      }));

      if (runRuntimeManager) {
        void runRuntimeManager.startRun(activeSessionId, text).catch((error) => {
          const message = error instanceof Error ? error.message : String(error);
          get().failRun(message);
        });
      } else if (runtimeRunner) {
        void runtimeRunner.run({ sessionId: activeSessionId, userMessage: text }).catch((error) => {
          const message = error instanceof Error ? error.message : String(error);
          get().failRun(message);
        });
      }
    },

    reattachToRun(handle: ActiveRunHandle) {
      // Rebuild state from the handle's buffered events
      let pendingText = handle.pendingAssistantText;
      const events: RuntimeEvent[] = [];
      for (const event of handle.eventBuffer) {
        if (event.type !== 'assistant.message.delta') {
          events.push(event);
        }
      }

      set({
        activeRunId: handle.runId,
        runStatus: 'running',
        runError: null,
        pendingAssistantText: pendingText,
        activeEvents: events.slice(-MAX_ACTIVE_EVENTS),
      });
    },

    async reloadActiveSessionHistory() {
      const { activeSessionId, pendingSetupBlocks, pendingApprovalBlocks } = get();
      if (!activeSessionId) return;

      // Drain pending blocks by appending them to the latest assistant message
      const hasPendingBlocks = pendingSetupBlocks.length > 0 || pendingApprovalBlocks.length > 0;
      if (hasPendingBlocks) {
        set({ pendingSetupBlocks: [], pendingApprovalBlocks: [] });
        const details = await getSessionWithDetails(
          sessionRepo, messageRepo, checkpointRepo, activeSessionId,
        );
        if (details) {
          const assistantMessages = details.messages
            .filter((m) => m.role === 'assistant');
          const latestAssistant = assistantMessages[assistantMessages.length - 1];
          if (latestAssistant) {
            for (const block of pendingSetupBlocks) {
              await appendContentBlock(messageRepo, latestAssistant.id, block, tsGen);
            }
            for (const block of pendingApprovalBlocks) {
              await appendContentBlock(messageRepo, latestAssistant.id, block, tsGen);
            }
          }
        }
      }

      const refreshed = await getSessionWithDetails(
        sessionRepo, messageRepo, checkpointRepo, activeSessionId,
      );
      if (!refreshed) return;
      set({ messages: refreshed.messages, pendingAssistantText: '' });
    },

    async maybeAutoTitleActiveSession() {
      const { activeSessionId } = get();
      if (!activeSessionId) return;
      const suggestion = await maybeGenerateTitle(
        sessionRepo,
        messageRepo,
        activeSessionId,
        null,
        tsGen,
      );
      if (!suggestion) return;
      const sessions = await listSessions(sessionRepo, 'active');
      set({ sessions });
    },

    appendDelta(content: string) {
      set((state) => ({
        pendingAssistantText: state.pendingAssistantText + content,
      }));
    },

    registerRunSession(runId: UUIDv7, sessionId: UUIDv7) {
      set((state) => ({
        runSessionById: {
          ...state.runSessionById,
          [runId]: sessionId,
        },
      }));
    },

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    finalizeRun(_summary: string) {
      set({
        runStatus: 'completed',
        pendingAssistantText: '',
      });
    },

    failRun(error: string) {
      set({
        runStatus: 'failed',
        runError: error,
        pendingAssistantText: '',
      });
    },

    pushEvent(event: RuntimeEvent) {
      set((state) => ({
        activeEvents: [...state.activeEvents, event].slice(-MAX_ACTIVE_EVENTS),
      }));
    },

    clearEvents() {
      set({ activeEvents: [] });
    },

    queueSetupReferenceBlock(block: SkillSetupReferenceBlock) {
      set((state) => ({
        pendingSetupBlocks: [...state.pendingSetupBlocks, block],
      }));
    },

    queueApprovalReferenceBlock(block: ApprovalReferenceBlock) {
      set((state) => ({
        pendingApprovalBlocks: [...state.pendingApprovalBlocks, block],
      }));
    },

    setInterruptedRunInfo(info: InterruptedRunInfo | null) {
      set({ interruptedRunInfo: info });
    },

    setAllInterruptedRuns(runs: InterruptedRunInfo[]) {
      const bySession: Record<string, InterruptedRunInfo> = {};
      for (const run of runs) {
        const existing = bySession[run.sessionId];
        // Keep the most recently interrupted run per session
        if (!existing || run.interruptedAt > existing.interruptedAt) {
          bySession[run.sessionId] = run;
        }
      }
      set({ interruptedRunsBySession: bySession });
    },

    dismissInterruptedRun() {
      const info = get().interruptedRunInfo;
      const newBySession = { ...get().interruptedRunsBySession };
      if (info) {
        delete newBySession[info.sessionId];
        if (checkpointGc) {
          void checkpointGc.collectDismissedRun(info.runId);
        }
      }
      set({ interruptedRunInfo: null, interruptedRunsBySession: newBySession, runStatus: 'idle', runError: null });
    },

    async cancelActiveRun() {
      const { activeRunId, runStatus } = get();
      if (runStatus !== 'running' || !activeRunId || !runRuntimeManager) return;
      await runRuntimeManager.cancelRun(activeRunId);
      set({ runStatus: 'idle', activeRunId: null, runError: null, pendingAssistantText: '' });
    },
  }));
}
