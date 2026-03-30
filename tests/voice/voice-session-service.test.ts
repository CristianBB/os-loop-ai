import { describe, it, expect, beforeEach } from 'vitest';
import type { VoiceSession, VoiceSessionState, UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  createVoiceSessionService,
  type VoiceSessionService,
} from '@/lib/voice/voice-session-service';
import { StubVoiceSessionRepository, makeIdGen, makeTsGen } from './voice-test-helpers';

describe('VoiceSessionService', () => {
  let repo: StubVoiceSessionRepository;
  let eventBus: RuntimeEventBus;
  let service: VoiceSessionService;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;
  let emittedEvents: RuntimeEvent[];

  beforeEach(() => {
    repo = new StubVoiceSessionRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    emittedEvents = [];
    eventBus.subscribeAll((event) => emittedEvents.push(event));
    service = createVoiceSessionService({ voiceSessionRepo: repo, eventBus, idGen, tsGen });
  });

  const CONV_SESSION_ID = '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7;

  describe('createVoiceSession', () => {
    it('persists a voice session with status idle', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      expect(session.status).toBe('idle');
      expect(session.conversationSessionId).toBe(CONV_SESSION_ID);
      expect(session.endedAt).toBeNull();
      expect(session.error).toBeNull();

      const persisted = await repo.get(session.id);
      expect(persisted).toEqual(session);
    });

    it('emits voice.state.changed event with voiceSessionId', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);

      const voiceEvents = emittedEvents.filter((e) => e.type === 'voice.state.changed');
      expect(voiceEvents).toHaveLength(1);
      expect(voiceEvents[0].payload).toEqual({
        voiceSessionId: session.id,
        state: 'idle',
        metadata: null,
      });
    });

    it('stores custom config', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID, { voice: 'alloy' });
      expect(session.config).toEqual({ voice: 'alloy' });
    });
  });

  describe('transitionState', () => {
    it('validates and applies a valid transition', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      emittedEvents.length = 0;

      const updated = await service.transitionState(session.id, 'listening');
      expect(updated.status).toBe('listening');

      const persisted = await repo.get(session.id);
      expect(persisted!.status).toBe('listening');
    });

    it('emits voice.state.changed on transition', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      emittedEvents.length = 0;

      await service.transitionState(session.id, 'listening');

      const voiceEvents = emittedEvents.filter((e) => e.type === 'voice.state.changed');
      expect(voiceEvents).toHaveLength(1);
      expect(voiceEvents[0].payload).toEqual({
        voiceSessionId: session.id,
        state: 'listening',
        metadata: null,
      });
    });

    it('throws on invalid transition', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      await expect(service.transitionState(session.id, 'speaking')).rejects.toThrow(
        /Invalid voice state transition/,
      );
    });

    it('throws when session not found', async () => {
      await expect(
        service.transitionState('01942e8f-8e3a-7000-8000-999999999999' as UUIDv7, 'listening'),
      ).rejects.toThrow(/not found/);
    });

    it('sets error on transition to failed', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      const updated = await service.transitionState(session.id, 'failed', 'Microphone error');
      expect(updated.error).toBe('Microphone error');
      expect(updated.status).toBe('failed');
    });

    it('chains multiple valid transitions', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      await service.transitionState(session.id, 'listening');
      await service.transitionState(session.id, 'transcribing');
      await service.transitionState(session.id, 'thinking');
      await service.transitionState(session.id, 'tool_activity');
      await service.transitionState(session.id, 'speaking');
      const final = await service.transitionState(session.id, 'idle');
      expect(final.status).toBe('idle');
    });
  });

  describe('endVoiceSession', () => {
    it('sets endedAt and transitions to idle', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      await service.transitionState(session.id, 'listening');

      const ended = await service.endVoiceSession(session.id);
      expect(ended.status).toBe('idle');
      expect(ended.endedAt).not.toBeNull();
    });

    it('can end a failed session', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      await service.transitionState(session.id, 'failed', 'error');

      const ended = await service.endVoiceSession(session.id);
      expect(ended.status).toBe('idle');
      expect(ended.endedAt).not.toBeNull();
      expect(ended.error).toBeNull();
    });
  });

  describe('getActiveSession', () => {
    it('returns session without endedAt', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      const active = await service.getActiveSession(CONV_SESSION_ID);
      expect(active).toBeDefined();
      expect(active!.id).toBe(session.id);
    });

    it('returns undefined when all sessions ended', async () => {
      const session = await service.createVoiceSession(CONV_SESSION_ID);
      await service.endVoiceSession(session.id);

      const active = await service.getActiveSession(CONV_SESSION_ID);
      expect(active).toBeUndefined();
    });

    it('returns undefined when no sessions exist', async () => {
      const active = await service.getActiveSession(CONV_SESSION_ID);
      expect(active).toBeUndefined();
    });
  });
});
