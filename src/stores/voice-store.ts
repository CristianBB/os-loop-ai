import { createStore as zustandCreateStore, type StoreApi } from 'zustand/vanilla';
import type { VoiceSessionState, UUIDv7 } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { VoiceSessionService } from '@/lib/voice/voice-session-service';

export interface VoiceStoreDeps {
  voiceSessionService: VoiceSessionService;
  eventBus: RuntimeEventBus;
}

export interface VoiceStoreState {
  activeVoiceSessionId: UUIDv7 | null;
  voiceState: VoiceSessionState;
  transcriptionText: string;
  error: string | null;

  startVoiceSession(conversationSessionId: UUIDv7): Promise<void>;
  stopListening(): Promise<void>;
  interrupt(): Promise<void>;
  endSession(): Promise<void>;
  setTranscriptionText(text: string): void;
  handleVoiceStateChanged(state: VoiceSessionState, voiceSessionId: UUIDv7): void;
}

export function createVoiceStore(deps: VoiceStoreDeps): StoreApi<VoiceStoreState> {
  const { voiceSessionService, eventBus } = deps;

  const store = zustandCreateStore<VoiceStoreState>((set, get) => ({
    activeVoiceSessionId: null,
    voiceState: 'idle',
    transcriptionText: '',
    error: null,

    async startVoiceSession(conversationSessionId: UUIDv7) {
      const session = await voiceSessionService.createVoiceSession(conversationSessionId);
      await voiceSessionService.transitionState(session.id, 'listening');
      set({ activeVoiceSessionId: session.id, voiceState: 'listening', error: null });
    },

    async stopListening() {
      const { activeVoiceSessionId } = get();
      if (!activeVoiceSessionId) return;
      await voiceSessionService.transitionState(activeVoiceSessionId, 'transcribing');
      set({ voiceState: 'transcribing' });
    },

    async interrupt() {
      const { activeVoiceSessionId } = get();
      if (!activeVoiceSessionId) return;
      await voiceSessionService.transitionState(activeVoiceSessionId, 'interrupted');
      set({ voiceState: 'interrupted' });
    },

    async endSession() {
      const { activeVoiceSessionId } = get();
      if (!activeVoiceSessionId) return;
      await voiceSessionService.endVoiceSession(activeVoiceSessionId);
      set({ activeVoiceSessionId: null, voiceState: 'idle', transcriptionText: '', error: null });
    },

    setTranscriptionText(text: string) {
      set({ transcriptionText: text });
    },

    handleVoiceStateChanged(state: VoiceSessionState, voiceSessionId: UUIDv7) {
      const { activeVoiceSessionId } = get();
      if (voiceSessionId !== activeVoiceSessionId) return;
      set({ voiceState: state });
      if (state === 'failed') {
        set({ error: 'Voice session failed' });
      }
    },
  }));

  // Subscribe to voice state events
  eventBus.subscribe('voice.state.changed', (event) => {
    store.getState().handleVoiceStateChanged(
      event.payload.state,
      event.payload.voiceSessionId as UUIDv7,
    );
  });

  return store;
}
