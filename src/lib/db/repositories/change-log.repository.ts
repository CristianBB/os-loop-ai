import type { UUIDv7, AgentChangeLog, AgentDocumentType } from '@/types';
import { DexieRepository } from './base.repository';
import type { AgentChangeLogRepository } from './interfaces';

export class DexieAgentChangeLogRepository
  extends DexieRepository<AgentChangeLog>
  implements AgentChangeLogRepository
{
  async getByDocumentId(documentId: UUIDv7): Promise<AgentChangeLog[]> {
    return this.table.where('documentId').equals(documentId).toArray();
  }

  async getByRunId(runId: UUIDv7): Promise<AgentChangeLog[]> {
    return this.table.where('runId').equals(runId).toArray();
  }

  async getByDocumentType(type: AgentDocumentType): Promise<AgentChangeLog[]> {
    return this.table.where('documentType').equals(type).toArray();
  }

  async getLatestByDocumentId(documentId: UUIDv7): Promise<AgentChangeLog | undefined> {
    const entries = await this.table
      .where('documentId')
      .equals(documentId)
      .sortBy('createdAt');
    return entries.length > 0 ? entries[entries.length - 1] : undefined;
  }
}
