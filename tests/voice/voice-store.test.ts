import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  createVoiceSessionService,
  type VoiceSessionService,
} from '@/lib/voice/voice-session-service';
import { createVoiceStore, type VoiceStoreState } from '@/stores/voice-store';
import { StubVoiceSessionRepository, makeIdGen, makeTsGen } from './voice-test-helpers';

describe('VoiceStore', () => {
  let repo: StubVoiceSessionRepository;
  let eventBus: RuntimeEventBus;
  let service: VoiceSessionService;
  let store: StoreApi<VoiceStoreState>;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;
  const CONV_ID = '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7;

  beforeEach(() => {
    repo = new StubVoiceSessionRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    service = createVoiceSessionService({ voiceSessionRepo: repo, eventBus, idGen, tsGen });
    store = createVoiceStore({ voiceSessionService: service, eventBus });
  });

  describe('initial state', () => {
    it('starts with idle and no active session', () => {
      const state = store.getState();
      expect(state.activeVoiceSessionId).toBeNull();
      expect(state.voiceState).toBe('idle');
      expect(state.transcriptionText).toBe('');
      expect(state.error).toBeNull();
    });
  });

  describe('startVoiceSession', () => {
    it('creates a session and transitions to listening', async () => {
      await store.getState().startVoiceSession(CONV_ID);
      const state = store.getState();
      expect(state.activeVoiceSessionId).not.toBeNull();
      expect(state.voiceState).toBe('listening');
    });
  });

  describe('stopListening', () => {
    it('transitions to transcribing', async () => {
      await store.getState().startVoiceSession(CONV_ID);
      await store.getState().stopListening();
      expect(store.getState().voiceState).toBe('transcribing');
    });
  });

  describe('interrupt', () => {
    it('transitions to interrupted from listening', async () => {
      await store.getState().startVoiceSession(CONV_ID);
      await store.getState().interrupt();
      expect(store.getState().voiceState).toBe('interrupted');
    });
  });

  describe('endSession', () => {
    it('clears activeVoiceSessionId and resets to idle', async () => {
      await store.getState().startVoiceSession(CONV_ID);
      await store.getState().endSession();
      expect(store.getState().activeVoiceSessionId).toBeNull();
      expect(store.getState().voiceState).toBe('idle');
    });
  });

  describe('setTranscriptionText', () => {
    it('updates transcription text', () => {
      store.getState().setTranscriptionText('hello world');
      expect(store.getState().transcriptionText).toBe('hello world');
    });
  });

  describe('event-driven state sync', () => {
    it('voice.state.changed events update voiceState', async () => {
      await store.getState().startVoiceSession(CONV_ID);
      const voiceSessionId = store.getState().activeVoiceSessionId!;

      // Simulate external state change via event
      eventBus.emit({
        eventId: idGen(),
        runId: voiceSessionId,
        timestamp: tsGen(),
        type: 'voice.state.changed',
        payload: {
          voiceSessionId,
          state: 'transcribing',
          metadata: null,
        },
      });

      expect(store.getState().voiceState).toBe('transcribing');
    });

    it('ignores voice events for different sessions', async () => {
      await store.getState().startVoiceSession(CONV_ID);
      const otherId = '01942e8f-8e3a-7000-8000-999999999999' as UUIDv7;

      eventBus.emit({
        eventId: idGen(),
        runId: otherId,
        timestamp: tsGen(),
        type: 'voice.state.changed',
        payload: {
          voiceSessionId: otherId,
          state: 'failed',
          metadata: null,
        },
      });

      // Should still be listening, not failed
      expect(store.getState().voiceState).toBe('listening');
    });
  });

  describe('coexistence with chat runtime', () => {
    it('voice state is independent of chat runtime events', async () => {
      await store.getState().startVoiceSession(CONV_ID);

      // Emit a non-voice runtime event
      eventBus.emit({
        eventId: idGen(),
        runId: idGen(),
        timestamp: tsGen(),
        type: 'run.created',
        payload: { sessionId: CONV_ID, trigger: 'user_message' },
      } as RuntimeEvent);

      // Voice state unchanged
      expect(store.getState().voiceState).toBe('listening');
    });
  });
});
