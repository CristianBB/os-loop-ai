import type { VoiceSession, VoiceSessionState, UUIDv7, IsoDateString } from '@/types';
import type { VoiceSessionRepository } from '@/lib/db/repositories/interfaces';

export { makeId, ts, ts2 } from '../db/db-test-helpers';

const AGENT_ID = '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7;
const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7;

let idCounter = 5000;
export function voiceId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function makeIdGen(): () => UUIDv7 {
  let c = 6000;
  return () => `01942e8f-8e3a-7000-8000-${String(++c).padStart(12, '0')}` as UUIDv7;
}

let tsCounter = 0;
export function makeTsGen(): () => IsoDateString {
  tsCounter = 0;
  return () => `2025-01-20T12:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;
}

export function makeVoiceSession(overrides?: Partial<VoiceSession>): VoiceSession {
  const id = voiceId();
  return {
    id,
    conversationSessionId: SESSION_ID,
    status: 'idle' as VoiceSessionState,
    startedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    endedAt: null,
    error: null,
    config: {},
    ...overrides,
  };
}

export class StubVoiceSessionRepository implements VoiceSessionRepository {
  private store = new Map<string, VoiceSession>();

  async get(id: string): Promise<VoiceSession | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<VoiceSession[]> {
    return [...this.store.values()];
  }
  async put(entity: VoiceSession): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: VoiceSession[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getByConversationSessionId(sessionId: UUIDv7): Promise<VoiceSession[]> {
    return [...this.store.values()].filter((s) => s.conversationSessionId === sessionId);
  }
  async getByStatus(status: VoiceSessionState): Promise<VoiceSession[]> {
    return [...this.store.values()].filter((s) => s.status === status);
  }
}
