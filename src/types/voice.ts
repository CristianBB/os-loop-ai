import type { IsoDateString, UUIDv7 } from './common';

export type VoiceSessionState =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'tool_activity'
  | 'speaking'
  | 'interrupted'
  | 'failed';

export interface VoiceSession {
  readonly id: UUIDv7;
  readonly conversationSessionId: UUIDv7;
  status: VoiceSessionState;
  startedAt: IsoDateString;
  endedAt: IsoDateString | null;
  error: string | null;
  config: Record<string, unknown>;
}

export interface VoiceTranscriptChunk {
  readonly id: UUIDv7;
  readonly sessionId: UUIDv7;
  text: string;
  isFinal: boolean;
  timestamp: IsoDateString;
}

/** Audio output chunk. `audio` is runtime-only (Blob) and not directly JSON-serializable. */
export interface VoiceOutputChunk {
  readonly id: UUIDv7;
  readonly sessionId: UUIDv7;
  audio: Blob;
  text: string | null;
  timestamp: IsoDateString;
}
