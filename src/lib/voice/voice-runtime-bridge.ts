import type { VoiceSessionState, UUIDv7, RuntimeEventType } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { VoiceSessionService } from './voice-session-service';

export interface VoiceRuntimeBridgeDeps {
  eventBus: RuntimeEventBus;
  voiceSessionService: VoiceSessionService;
}

const EVENT_TO_VOICE_STATE: Partial<Record<RuntimeEventType, VoiceSessionState>> = {
  'thinking.started': 'thinking',
  'tool.started': 'tool_activity',
  'tool.completed': 'thinking',
  'tool.failed': 'thinking',
  'assistant.message.started': 'speaking',
  'run.failed': 'failed',
};

export function createVoiceRuntimeBridge(deps: VoiceRuntimeBridgeDeps) {
  const { eventBus, voiceSessionService } = deps;

  return {
    attach(voiceSessionId: UUIDv7): () => void {
      return eventBus.subscribeAll((event) => {
        const targetState = EVENT_TO_VOICE_STATE[event.type];
        if (!targetState) return;

        void (async () => {
          try {
            const errorMsg =
              event.type === 'run.failed'
                ? (event.payload as { error?: string }).error
                : undefined;
            await voiceSessionService.transitionState(voiceSessionId, targetState, errorMsg);
          } catch {
            // Invalid transition or session not found — silently skip
          }
        })();
      });
    },
  };
}
