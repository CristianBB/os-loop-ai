import type { UUIDv7 } from '@/types';
import type { SkillNormalizationAuditRecord } from '@/types/skill-read-models';
import type { SkillNormalizationAuditRecordRow } from '../records/skill-records';
import {
  toSkillNormalizationAuditRecordRow,
  fromSkillNormalizationAuditRecordRow,
} from '../mappers/skill-normalization-audit.mapper';
import { DexieRepository } from './base.repository';
import type { SkillNormalizationAuditRepository } from './interfaces';

export class DexieSkillNormalizationAuditRepository
  extends DexieRepository<SkillNormalizationAuditRecordRow>
  implements SkillNormalizationAuditRepository
{
  async get(id: string): Promise<SkillNormalizationAuditRecord | undefined> {
    const record = await this.table.get(id);
    return record ? fromSkillNormalizationAuditRecordRow(record) : undefined;
  }

  async getAll(): Promise<SkillNormalizationAuditRecord[]> {
    const records = await this.table.toArray();
    return records.map(fromSkillNormalizationAuditRecordRow);
  }

  async put(entity: SkillNormalizationAuditRecord): Promise<string> {
    return this.table.put(toSkillNormalizationAuditRecordRow(entity)) as Promise<string>;
  }

  async bulkPut(entities: SkillNormalizationAuditRecord[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toSkillNormalizationAuditRecordRow), {
      allKeys: true,
    }) as Promise<string[]>;
  }

  async listByWorkspace(workspaceId: string): Promise<SkillNormalizationAuditRecord[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.map(fromSkillNormalizationAuditRecordRow);
  }

  async listByCanonicalDefinitionId(
    canonicalSkillDefinitionId: UUIDv7,
  ): Promise<SkillNormalizationAuditRecord[]> {
    const records = await this.table
      .where('canonicalSkillDefinitionId')
      .equals(canonicalSkillDefinitionId)
      .toArray();
    return records.map(fromSkillNormalizationAuditRecordRow);
  }
}
