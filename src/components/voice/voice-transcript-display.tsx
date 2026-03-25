'use client';

import { useVoiceStore } from '@/stores/voice-store-context';

export function VoiceTranscriptDisplay() {
  const voiceState = useVoiceStore((s) => s.voiceState);
  const transcriptionText = useVoiceStore((s) => s.transcriptionText);

  if (voiceState === 'idle' || !transcriptionText) return null;

  return (
    <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm">
      {transcriptionText}
    </div>
  );
}
