import type { AgentDocument, AgentDocumentType } from '@/types';
import { DexieRepository } from './base.repository';
import type { AgentDocumentRepository } from './interfaces';

export class DexieAgentDocumentRepository
  extends DexieRepository<AgentDocument>
  implements AgentDocumentRepository
{
  async getByDocumentType(type: AgentDocumentType): Promise<AgentDocument[]> {
    return this.table.where('documentType').equals(type).toArray();
  }
}
