import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  ConversationSession,
  ConversationMessage,
  RuntimeEvent,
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
import type { SkillSetupReferenceBlock } from '@/types';
import { maybeGenerateTitle } from '@/lib/conversations/title-service';
import type { ChatRuntimeRunner } from '@/lib/runtime/chat-runtime-runner';

export interface ChatStoreDeps {
  sessionRepo: ConversationSessionRepository;
  messageRepo: ConversationMessageRepository;
  checkpointRepo: CheckpointSummaryRepository;
  eventBus: RuntimeEventBus;
  runtimeRunner?: ChatRuntimeRunner;
  agentId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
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

  loadSessions: () => Promise<void>;
  createChat: () => Promise<UUIDv7>;
  switchChat: (sessionId: UUIDv7) => Promise<void>;
  renameChat: (sessionId: UUIDv7, title: string) => Promise<void>;
  archiveChat: (sessionId: UUIDv7) => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  reloadActiveSessionHistory: () => Promise<void>;
  maybeAutoTitleActiveSession: () => Promise<void>;
  appendDelta: (content: string) => void;
  registerRunSession: (runId: UUIDv7, sessionId: UUIDv7) => void;
  finalizeRun: (summary: string) => void;
  failRun: (error: string) => void;
  pushEvent: (event: RuntimeEvent) => void;
  clearEvents: () => void;
  queueSetupReferenceBlock: (block: SkillSetupReferenceBlock) => void;
}

export function createChatStore(deps: ChatStoreDeps): StoreApi<ChatStoreState> {
  const { sessionRepo, messageRepo, checkpointRepo, runtimeRunner, agentId, idGen, tsGen } = deps;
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
      set({
        activeSessionId: sessionId,
        messages,
        pendingAssistantText: '',
        runStatus: hasInterrupted ? 'failed' : 'idle',
        runError: hasInterrupted ? 'Previous run was interrupted' : null,
        activeRunId: null,
        runSessionById: {},
        activeEvents: [],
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
      }));

      if (runtimeRunner) {
        void runtimeRunner.run({ sessionId: activeSessionId, userMessage: text }).catch((error) => {
          const message = error instanceof Error ? error.message : String(error);
          get().failRun(message);
        });
      }
    },

    async reloadActiveSessionHistory() {
      const { activeSessionId, pendingSetupBlocks } = get();
      if (!activeSessionId) return;

      // Drain pending setup blocks by appending them to the latest assistant message
      if (pendingSetupBlocks.length > 0) {
        set({ pendingSetupBlocks: [] });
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
  }));
}
