import type { UUIDv7, VoiceSession, VoiceSessionState } from '@/types';
import { DexieRepository } from './base.repository';
import type { VoiceSessionRepository } from './interfaces';

export class DexieVoiceSessionRepository
  extends DexieRepository<VoiceSession>
  implements VoiceSessionRepository
{
  async getByConversationSessionId(sessionId: UUIDv7): Promise<VoiceSession[]> {
    return this.table.where('conversationSessionId').equals(sessionId).toArray();
  }

  async getByStatus(status: VoiceSessionState): Promise<VoiceSession[]> {
    return this.table.where('status').equals(status).toArray();
  }
}
