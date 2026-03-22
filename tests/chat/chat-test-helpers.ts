import type {
  ConversationSession,
  ConversationMessage,
  ConversationStatus,
  RuntimeEventType,
  RuntimeEventPayloadMap,
  RuntimeEventOf,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type { ConversationSessionRepository } from '@/lib/db/repositories/interfaces';

// Re-export shared helpers
export { makeId, ts, ts2 } from '../db/db-test-helpers';
export {
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
} from '../runtime/runtime-test-helpers';

export const ts3 = '2025-01-17T08:00:00.000Z' as IsoDateString;

let idCounter = 900;
export function chatId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function makeIdGen(): () => UUIDv7 {
  let c = 2000;
  return () => `01942e8f-8e3a-7000-8000-${String(++c).padStart(12, '0')}` as UUIDv7;
}

let tsCounter = 0;
export function makeTsGen(): () => IsoDateString {
  tsCounter = 0;
  return () => `2025-01-20T10:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;
}

export const AGENT_ID = '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7;

export function makeSession(overrides?: Partial<ConversationSession>): ConversationSession {
  const id = chatId();
  return {
    id,
    agentId: AGENT_ID,
    title: null,
    titleSource: null,
    status: 'active' as ConversationStatus,
    createdAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    updatedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    lastMessageAt: null,
    ...overrides,
  };
}

export function makeMessage(overrides?: Partial<ConversationMessage>): ConversationMessage {
  const id = chatId();
  return {
    id,
    sessionId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    role: 'user',
    contentBlocks: [{ type: 'text', text: 'Hello' }],
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    updatedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    linkedRunId: null,
    ...overrides,
  };
}

export function makeRuntimeEvent<T extends RuntimeEventType>(
  type: T,
  payload: RuntimeEventPayloadMap[T],
  overrides?: Partial<Omit<RuntimeEventOf<T>, 'type' | 'payload'>>,
): RuntimeEventOf<T> {
  return {
    eventId: chatId(),
    runId: '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7,
    timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
    type,
    payload,
    ...overrides,
  };
}

// ─── Stub Session Repository ───

export class StubConversationSessionRepository implements ConversationSessionRepository {
  private store = new Map<string, ConversationSession>();

  async get(id: string): Promise<ConversationSession | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<ConversationSession[]> {
    return [...this.store.values()];
  }
  async put(entity: ConversationSession): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: ConversationSession[]): Promise<string[]> {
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
  async getByStatus(status: ConversationStatus): Promise<ConversationSession[]> {
    return [...this.store.values()].filter((s) => s.status === status);
  }
  async listByLastMessageAt(status?: ConversationStatus): Promise<ConversationSession[]> {
    let sessions = [...this.store.values()];
    if (status) {
      sessions = sessions.filter((s) => s.status === status);
    }
    return sessions.sort((a, b) => {
      const aTime = a.lastMessageAt ?? a.createdAt;
      const bTime = b.lastMessageAt ?? b.createdAt;
      return bTime.localeCompare(aTime);
    });
  }
}
