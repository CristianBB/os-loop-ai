import type { UUIDv7, VoiceOutputCapability } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { VoiceSessionService } from './voice-session-service';
import type { ChatRuntimeRunner } from '@/lib/runtime/chat-runtime-runner';

export interface VoiceFlowOrchestratorDeps {
  voiceSessionService: VoiceSessionService;
  voiceRuntimeBridge: { attach(voiceSessionId: UUIDv7): () => void };
  chatRuntimeRunner: ChatRuntimeRunner;
  eventBus: RuntimeEventBus;
  voiceOutput?: VoiceOutputCapability;
  continuousMode?: boolean;
}

export interface VoiceFlowOrchestrator {
  handleTranscriptionComplete(
    voiceSessionId: UUIDv7,
    conversationSessionId: UUIDv7,
    text: string,
  ): Promise<void>;
  handleSpeakingComplete(voiceSessionId: UUIDv7): Promise<void>;
}

export function createVoiceFlowOrchestrator(
  deps: VoiceFlowOrchestratorDeps,
): VoiceFlowOrchestrator {
  const {
    voiceSessionService,
    voiceRuntimeBridge,
    chatRuntimeRunner,
    eventBus,
    voiceOutput,
    continuousMode = false,
  } = deps;

  return {
    async handleTranscriptionComplete(voiceSessionId, conversationSessionId, text) {
      // Transition from transcribing to thinking
      await voiceSessionService.transitionState(voiceSessionId, 'thinking');

      // Attach bridge to observe runtime events and map them to voice states
      const detach = voiceRuntimeBridge.attach(voiceSessionId);

      // Capture final response content for TTS
      let finalContent: string | null = null;
      const unsubMessage = eventBus.subscribe('assistant.message.completed', (event) => {
        finalContent = event.payload.finalContent;
      });

      try {
        await chatRuntimeRunner.run({
          sessionId: conversationSessionId,
          userMessage: text,
        });

        // After runtime completes, synthesize speech if capability available
        if (voiceOutput && finalContent) {
          await voiceOutput.synthesize(finalContent, voiceOutput.supportedVoices[0]);
        }
      } finally {
        detach();
        unsubMessage();
      }
    },

    async handleSpeakingComplete(voiceSessionId) {
      const targetState = continuousMode ? 'listening' : 'idle';
      await voiceSessionService.transitionState(voiceSessionId, targetState);
    },
  };
}
