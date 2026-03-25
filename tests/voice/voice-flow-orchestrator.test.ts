import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { UUIDv7, IsoDateString, VoiceOutputCapability } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  createVoiceSessionService,
  type VoiceSessionService,
} from '@/lib/voice/voice-session-service';
import { createVoiceRuntimeBridge } from '@/lib/voice/voice-runtime-bridge';
import {
  createVoiceFlowOrchestrator,
  type VoiceFlowOrchestrator,
} from '@/lib/voice/voice-flow-orchestrator';
import type { ChatRuntimeRunner, ChatRuntimeRunInput } from '@/lib/runtime/chat-runtime-runner';
import { StubVoiceSessionRepository, makeIdGen, makeTsGen } from './voice-test-helpers';

function createMockRuntimeRunner(): ChatRuntimeRunner & { calls: ChatRuntimeRunInput[] } {
  const calls: ChatRuntimeRunInput[] = [];
  return {
    calls,
    async run(input: ChatRuntimeRunInput) {
      calls.push(input);
    },
    async resumeFromCheckpoint() {},
  };
}

function createMockVoiceOutput(): VoiceOutputCapability & {
  calls: Array<{ text: string; voice: string }>;
} {
  const calls: Array<{ text: string; voice: string }> = [];
  return {
    supportedVoices: ['alloy', 'echo'],
    calls,
    async synthesize(text: string, voice: string): Promise<Blob> {
      calls.push({ text, voice });
      return new Blob(['audio-data'], { type: 'audio/mp3' });
    },
  };
}

describe('VoiceFlowOrchestrator', () => {
  let repo: StubVoiceSessionRepository;
  let eventBus: RuntimeEventBus;
  let service: VoiceSessionService;
  let runtimeRunner: ReturnType<typeof createMockRuntimeRunner>;
  let orchestrator: VoiceFlowOrchestrator;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;
  const CONV_ID = '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7;

  beforeEach(() => {
    repo = new StubVoiceSessionRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    service = createVoiceSessionService({ voiceSessionRepo: repo, eventBus, idGen, tsGen });
    runtimeRunner = createMockRuntimeRunner();
  });

  async function setupTranscribingSession(): Promise<UUIDv7> {
    const session = await service.createVoiceSession(CONV_ID);
    await service.transitionState(session.id, 'listening');
    await service.transitionState(session.id, 'transcribing');
    return session.id;
  }

  describe('handleTranscriptionComplete', () => {
    it('calls chatRuntimeRunner.run with correct args', async () => {
      const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
      orchestrator = createVoiceFlowOrchestrator({
        voiceSessionService: service,
        voiceRuntimeBridge: bridge,
        chatRuntimeRunner: runtimeRunner,
        eventBus,
      });

      const voiceSessionId = await setupTranscribingSession();
      await orchestrator.handleTranscriptionComplete(voiceSessionId, CONV_ID, 'What is the weather?');

      expect(runtimeRunner.calls).toHaveLength(1);
      expect(runtimeRunner.calls[0]).toEqual({
        sessionId: CONV_ID,
        userMessage: 'What is the weather?',
      });
    });

    it('transitions voice state to thinking before running', async () => {
      const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
      orchestrator = createVoiceFlowOrchestrator({
        voiceSessionService: service,
        voiceRuntimeBridge: bridge,
        chatRuntimeRunner: runtimeRunner,
        eventBus,
      });

      const voiceSessionId = await setupTranscribingSession();

      // Capture state at the time run() is called
      let stateAtRunTime: string | null = null;
      runtimeRunner.run = async (input: ChatRuntimeRunInput) => {
        const session = await repo.get(voiceSessionId);
        stateAtRunTime = session!.status;
      };

      await orchestrator.handleTranscriptionComplete(voiceSessionId, CONV_ID, 'Hello');
      expect(stateAtRunTime).toBe('thinking');
    });

    it('calls TTS when voiceOutput capability is available', async () => {
      const voiceOutput = createMockVoiceOutput();
      const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
      orchestrator = createVoiceFlowOrchestrator({
        voiceSessionService: service,
        voiceRuntimeBridge: bridge,
        chatRuntimeRunner: runtimeRunner,
        eventBus,
        voiceOutput,
      });

      const voiceSessionId = await setupTranscribingSession();

      // Make runtime runner emit assistant.message.completed after run
      runtimeRunner.run = async () => {
        eventBus.emit({
          eventId: idGen(),
          runId: idGen(),
          timestamp: tsGen(),
          type: 'assistant.message.completed',
          payload: { messageId: 'm1', finalContent: 'The weather is sunny.' },
        });
      };

      await orchestrator.handleTranscriptionComplete(voiceSessionId, CONV_ID, 'What is the weather?');

      expect(voiceOutput.calls).toHaveLength(1);
      expect(voiceOutput.calls[0].text).toBe('The weather is sunny.');
    });

    it('does not call TTS when voiceOutput is absent', async () => {
      const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
      orchestrator = createVoiceFlowOrchestrator({
        voiceSessionService: service,
        voiceRuntimeBridge: bridge,
        chatRuntimeRunner: runtimeRunner,
        eventBus,
      });

      const voiceSessionId = await setupTranscribingSession();

      runtimeRunner.run = async () => {
        eventBus.emit({
          eventId: idGen(),
          runId: idGen(),
          timestamp: tsGen(),
          type: 'assistant.message.completed',
          payload: { messageId: 'm1', finalContent: 'Response text.' },
        });
      };

      await orchestrator.handleTranscriptionComplete(voiceSessionId, CONV_ID, 'Hello');
      // No crash, no TTS — just completes
    });
  });

  describe('handleSpeakingComplete', () => {
    it('transitions to idle by default', async () => {
      const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
      orchestrator = createVoiceFlowOrchestrator({
        voiceSessionService: service,
        voiceRuntimeBridge: bridge,
        chatRuntimeRunner: runtimeRunner,
        eventBus,
      });

      // Setup a speaking session
      const session = await service.createVoiceSession(CONV_ID);
      await service.transitionState(session.id, 'listening');
      await service.transitionState(session.id, 'transcribing');
      await service.transitionState(session.id, 'thinking');
      await service.transitionState(session.id, 'speaking');

      await orchestrator.handleSpeakingComplete(session.id);
      const updated = await repo.get(session.id);
      expect(updated!.status).toBe('idle');
    });

    it('transitions to listening in continuous mode', async () => {
      const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
      orchestrator = createVoiceFlowOrchestrator({
        voiceSessionService: service,
        voiceRuntimeBridge: bridge,
        chatRuntimeRunner: runtimeRunner,
        eventBus,
        continuousMode: true,
      });

      const session = await service.createVoiceSession(CONV_ID);
      await service.transitionState(session.id, 'listening');
      await service.transitionState(session.id, 'transcribing');
      await service.transitionState(session.id, 'thinking');
      await service.transitionState(session.id, 'speaking');

      await orchestrator.handleSpeakingComplete(session.id);
      const updated = await repo.get(session.id);
      expect(updated!.status).toBe('listening');
    });
  });
});
