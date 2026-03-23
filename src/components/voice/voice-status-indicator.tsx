'use client';

import { useVoiceStore } from '@/stores/voice-store-context';
import type { VoiceSessionState } from '@/types';

const STATE_LABELS: Partial<Record<VoiceSessionState, string>> = {
  listening: 'Listening...',
  transcribing: 'Transcribing...',
  thinking: 'Thinking...',
  tool_activity: 'Processing...',
  speaking: 'Speaking...',
  interrupted: 'Interrupted',
};

export function VoiceStatusIndicator() {
  const voiceState = useVoiceStore((s) => s.voiceState);
  const error = useVoiceStore((s) => s.error);
  const transcriptionText = useVoiceStore((s) => s.transcriptionText);

  if (voiceState === 'idle') return null;

  if (voiceState === 'failed') {
    return (
      <div className="flex items-center gap-2 rounded-md bg-red-50 px-3 py-1.5 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
        <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
        {error || 'Voice session failed'}
      </div>
    );
  }

  const label = STATE_LABELS[voiceState] ?? voiceState;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2 rounded-md bg-blue-50 px-3 py-1.5 text-sm text-blue-700 dark:bg-blue-950 dark:text-blue-300">
        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-blue-500" />
        {label}
      </div>
      {transcriptionText && (
        <p className="px-3 text-sm text-muted-foreground">{transcriptionText}</p>
      )}
    </div>
  );
}
