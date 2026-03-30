import type {
  UUIDv7,
  ConversationSession,
  ConversationStatus,
  ConversationMessage,
  ConversationCheckpointSummary,
  MessageStatus,
} from '@/types';
import { DexieRepository } from './base.repository';
import type {
  ConversationSessionRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
} from './interfaces';

export class DexieConversationSessionRepository
  extends DexieRepository<ConversationSession>
  implements ConversationSessionRepository
{
  async getByStatus(status: ConversationStatus): Promise<ConversationSession[]> {
    return this.table.where('status').equals(status).toArray();
  }

  async listByLastMessageAt(status?: ConversationStatus): Promise<ConversationSession[]> {
    if (status) {
      const results = await this.table.where('status').equals(status).toArray();
      return results.sort((a, b) => {
        const aTime = a.lastMessageAt ?? a.createdAt;
        const bTime = b.lastMessageAt ?? b.createdAt;
        return bTime.localeCompare(aTime);
      });
    }
    const results = await this.table.toArray();
    return results.sort((a, b) => {
      const aTime = a.lastMessageAt ?? a.createdAt;
      const bTime = b.lastMessageAt ?? b.createdAt;
      return bTime.localeCompare(aTime);
    });
  }
}

export class DexieConversationMessageRepository
  extends DexieRepository<ConversationMessage>
  implements ConversationMessageRepository
{
  async getBySessionId(sessionId: UUIDv7): Promise<ConversationMessage[]> {
    return this.table.where('sessionId').equals(sessionId).sortBy('createdAt');
  }

  async getLatestBySessionId(sessionId: UUIDv7, limit: number): Promise<ConversationMessage[]> {
    const all = await this.table.where('sessionId').equals(sessionId).sortBy('createdAt');
    return all.slice(-limit);
  }

  async getCountBySessionId(sessionId: UUIDv7): Promise<number> {
    return this.table.where('sessionId').equals(sessionId).count();
  }

  async getByStatus(status: MessageStatus): Promise<ConversationMessage[]> {
    return this.table.where('status').equals(status).toArray();
  }
}

export class DexieCheckpointSummaryRepository
  extends DexieRepository<ConversationCheckpointSummary>
  implements CheckpointSummaryRepository
{
  async getBySessionId(sessionId: UUIDv7): Promise<ConversationCheckpointSummary[]> {
    return this.table.where('sessionId').equals(sessionId).toArray();
  }
}
