'use client';

import { Mic, MicOff } from 'lucide-react';
import { useVoiceStore } from '@/stores/voice-store-context';
import { Button } from '@/components/ui/button';
import type { UUIDv7 } from '@/types';

interface VoiceButtonProps {
  conversationSessionId: UUIDv7;
  disabled?: boolean;
}

export function VoiceButton({ conversationSessionId, disabled }: VoiceButtonProps) {
  const voiceState = useVoiceStore((s) => s.voiceState);
  const activeVoiceSessionId = useVoiceStore((s) => s.activeVoiceSessionId);
  const startVoiceSession = useVoiceStore((s) => s.startVoiceSession);
  const endSession = useVoiceStore((s) => s.endSession);

  const isActive = activeVoiceSessionId !== null && voiceState !== 'idle';

  async function handleClick() {
    if (isActive) {
      await endSession();
    } else {
      await startVoiceSession(conversationSessionId);
    }
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="voice"
      data-active={isActive ? 'true' : undefined}
      disabled={disabled}
      onClick={handleClick}
      className={isActive ? 'text-red-500 hover:text-red-600' : 'text-muted-foreground hover:text-foreground'}
    >
      {isActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
    </Button>
  );
}
