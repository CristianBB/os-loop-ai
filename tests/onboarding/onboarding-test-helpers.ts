import type {
  AgentDocument,
  AgentDocumentType,
  SecretRecord,
  CredentialBinding,
  ConversationSession,
  ConversationMessage,
  ConversationStatus,
  ConversationCheckpointSummary,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type {
  AgentDocumentRepository,
  SecretRecordRepository,
  CredentialBindingRepository,
  ConversationSessionRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
} from '@/lib/db/repositories/interfaces';

let idCounter = 9000;
export function onboardingId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function makeIdGen(): () => UUIDv7 {
  let c = 9500;
  return () => `01942e8f-8e3a-7000-8000-${String(++c).padStart(12, '0')}` as UUIDv7;
}

let tsCounter = 0;
export function makeTsGen(): () => IsoDateString {
  tsCounter = 0;
  return () => `2025-03-01T12:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;
}

export class StubAgentDocumentRepository implements AgentDocumentRepository {
  private store = new Map<string, AgentDocument>();

  async get(id: string): Promise<AgentDocument | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<AgentDocument[]> {
    return [...this.store.values()];
  }
  async put(entity: AgentDocument): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: AgentDocument[]): Promise<string[]> {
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
  async getByDocumentType(type: AgentDocumentType): Promise<AgentDocument[]> {
    return [...this.store.values()].filter((d) => d.documentType === type);
  }
}

export class StubSecretRecordRepository implements SecretRecordRepository {
  private store = new Map<string, SecretRecord>();

  async get(id: string): Promise<SecretRecord | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<SecretRecord[]> {
    return [...this.store.values()];
  }
  async put(entity: SecretRecord): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: SecretRecord[]): Promise<string[]> {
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
  async getByName(name: string): Promise<SecretRecord | undefined> {
    return [...this.store.values()].find((r) => r.name === name);
  }
}

export class StubCredentialBindingRepository implements CredentialBindingRepository {
  private store = new Map<string, CredentialBinding>();

  async get(id: string): Promise<CredentialBinding | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<CredentialBinding[]> {
    return [...this.store.values()];
  }
  async put(entity: CredentialBinding): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: CredentialBinding[]): Promise<string[]> {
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
  async getBySecretId(id: UUIDv7): Promise<CredentialBinding[]> {
    return [...this.store.values()].filter((b) => b.secretId === id);
  }
  async getByTarget(targetType: string, targetId: string): Promise<CredentialBinding[]> {
    return [...this.store.values()].filter(
      (b) => b.targetType === targetType && b.targetId === targetId,
    );
  }
  async getActive(): Promise<CredentialBinding[]> {
    return [...this.store.values()].filter((b) => b.revokedAt === null);
  }
}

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
  async listByLastMessageAt(): Promise<ConversationSession[]> {
    return [...this.store.values()].sort((a, b) => {
      const aTime = a.lastMessageAt ?? a.createdAt;
      const bTime = b.lastMessageAt ?? b.createdAt;
      return bTime.localeCompare(aTime);
    });
  }
}

export class StubConversationMessageRepository implements ConversationMessageRepository {
  private store = new Map<string, ConversationMessage>();

  async get(id: string): Promise<ConversationMessage | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<ConversationMessage[]> {
    return [...this.store.values()];
  }
  async put(entity: ConversationMessage): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: ConversationMessage[]): Promise<string[]> {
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
  async getBySessionId(sessionId: UUIDv7): Promise<ConversationMessage[]> {
    return [...this.store.values()].filter((m) => m.sessionId === sessionId);
  }
  async getLatestBySessionId(sessionId: UUIDv7, limit: number): Promise<ConversationMessage[]> {
    return (await this.getBySessionId(sessionId)).slice(-limit);
  }
  async getCountBySessionId(sessionId: UUIDv7): Promise<number> {
    return (await this.getBySessionId(sessionId)).length;
  }
  async getByStatus(status: import('@/types').MessageStatus): Promise<ConversationMessage[]> {
    return [...this.store.values()].filter((m) => m.status === status);
  }
}

export class StubCheckpointSummaryRepository implements CheckpointSummaryRepository {
  private store = new Map<string, ConversationCheckpointSummary>();

  async get(id: string): Promise<ConversationCheckpointSummary | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<ConversationCheckpointSummary[]> {
    return [...this.store.values()];
  }
  async put(entity: ConversationCheckpointSummary): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: ConversationCheckpointSummary[]): Promise<string[]> {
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
  async getBySessionId(sessionId: UUIDv7): Promise<ConversationCheckpointSummary[]> {
    return [...this.store.values()].filter((c) => c.sessionId === sessionId);
  }
}
