import type { VoiceSession, VoiceSessionState, UUIDv7, IsoDateString } from '@/types';
import type { VoiceSessionRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { assertTransition } from './voice-state-machine';

export interface VoiceSessionServiceDeps {
  voiceSessionRepo: VoiceSessionRepository;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface VoiceSessionService {
  createVoiceSession(
    conversationSessionId: UUIDv7,
    config?: Record<string, unknown>,
  ): Promise<VoiceSession>;
  transitionState(
    voiceSessionId: UUIDv7,
    newState: VoiceSessionState,
    errorMessage?: string,
  ): Promise<VoiceSession>;
  endVoiceSession(voiceSessionId: UUIDv7): Promise<VoiceSession>;
  getActiveSession(conversationSessionId: UUIDv7): Promise<VoiceSession | undefined>;
}

export function createVoiceSessionService(deps: VoiceSessionServiceDeps): VoiceSessionService {
  const { voiceSessionRepo, eventBus, idGen, tsGen } = deps;

  function emitStateChanged(voiceSessionId: UUIDv7, state: VoiceSessionState): void {
    eventBus.emit({
      eventId: idGen(),
      runId: voiceSessionId,
      timestamp: tsGen(),
      type: 'voice.state.changed' as const,
      payload: {
        voiceSessionId,
        state,
        metadata: null,
      },
    });
  }

  return {
    async createVoiceSession(conversationSessionId, config = {}) {
      const session: VoiceSession = {
        id: idGen(),
        conversationSessionId,
        status: 'idle',
        startedAt: tsGen(),
        endedAt: null,
        error: null,
        config,
      };

      await voiceSessionRepo.put(session);
      emitStateChanged(session.id, 'idle');
      return session;
    },

    async transitionState(voiceSessionId, newState, errorMessage) {
      const session = await voiceSessionRepo.get(voiceSessionId);
      if (!session) {
        throw new Error(`Voice session not found: ${voiceSessionId}`);
      }

      assertTransition(session.status, newState);

      session.status = newState;
      if (newState === 'failed' && errorMessage) {
        session.error = errorMessage;
      }

      await voiceSessionRepo.put(session);
      emitStateChanged(voiceSessionId, newState);
      return session;
    },

    async endVoiceSession(voiceSessionId) {
      const session = await voiceSessionRepo.get(voiceSessionId);
      if (!session) {
        throw new Error(`Voice session not found: ${voiceSessionId}`);
      }

      if (session.status !== 'idle') {
        assertTransition(session.status, 'idle');
      }

      session.status = 'idle';
      session.endedAt = tsGen();
      session.error = null;

      await voiceSessionRepo.put(session);
      emitStateChanged(voiceSessionId, 'idle');
      return session;
    },

    async getActiveSession(conversationSessionId) {
      const sessions = await voiceSessionRepo.getByConversationSessionId(conversationSessionId);
      return sessions.find((s) => s.endedAt === null);
    },
  };
}
