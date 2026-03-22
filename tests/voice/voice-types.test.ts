import { describe, it, expect } from 'vitest';
import type {
  VoiceSessionState,
  VoiceSession,
  VoiceStateChangedPayload,
  UUIDv7,
  IsoDateString,
} from '@/types';

describe('Voice types', () => {
  const ALL_VOICE_STATES: VoiceSessionState[] = [
    'idle',
    'listening',
    'transcribing',
    'thinking',
    'tool_activity',
    'speaking',
    'interrupted',
    'failed',
  ];

  it('VoiceSessionState has exactly 8 states', () => {
    expect(ALL_VOICE_STATES).toHaveLength(8);
    // Each value is assignable to VoiceSessionState (TypeScript enforces at compile time)
    const set = new Set(ALL_VOICE_STATES);
    expect(set.size).toBe(8);
  });

  it('VoiceSession has conversationSessionId field', () => {
    const session: VoiceSession = {
      id: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
      conversationSessionId: '01942e8f-0000-7000-8000-000000000002' as UUIDv7,
      status: 'idle',
      startedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      endedAt: null,
      error: null,
      config: {},
    };
    expect(session.conversationSessionId).toBe('01942e8f-0000-7000-8000-000000000002');
  });

  it('VoiceSession has error field', () => {
    const session: VoiceSession = {
      id: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
      conversationSessionId: '01942e8f-0000-7000-8000-000000000002' as UUIDv7,
      status: 'failed',
      startedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      endedAt: null,
      error: 'Microphone access denied',
      config: {},
    };
    expect(session.error).toBe('Microphone access denied');
  });

  it('VoiceStateChangedPayload has voiceSessionId field', () => {
    const payload: VoiceStateChangedPayload = {
      voiceSessionId: '01942e8f-0000-7000-8000-000000000001',
      state: 'listening',
      metadata: null,
    };
    expect(payload.voiceSessionId).toBe('01942e8f-0000-7000-8000-000000000001');
  });
});
