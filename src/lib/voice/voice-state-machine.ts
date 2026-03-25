import type { VoiceSessionState } from '@/types';

export const VOICE_TRANSITIONS: Record<VoiceSessionState, readonly VoiceSessionState[]> = {
  idle: ['listening', 'failed'],
  listening: ['transcribing', 'interrupted', 'failed', 'idle'],
  transcribing: ['thinking', 'failed', 'idle'],
  thinking: ['tool_activity', 'speaking', 'failed', 'interrupted'],
  tool_activity: ['thinking', 'speaking', 'failed', 'interrupted'],
  speaking: ['listening', 'idle', 'interrupted', 'failed'],
  interrupted: ['idle', 'listening', 'failed'],
  failed: ['idle'],
};

export function isValidTransition(from: VoiceSessionState, to: VoiceSessionState): boolean {
  if (from === to) return false;
  return VOICE_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: VoiceSessionState, to: VoiceSessionState): void {
  if (!isValidTransition(from, to)) {
    throw new Error(`Invalid voice state transition: ${from} → ${to}`);
  }
}
