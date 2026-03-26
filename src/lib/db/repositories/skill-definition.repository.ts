import type { SkillSourceType } from '@/types';
import type { SkillDefinition, SkillDefinitionLifecycleStatus } from '@/types/skill-definition';
import type { SkillDefinitionRecord } from '../records/skill-records';
import { toSkillDefinitionRecord, fromSkillDefinitionRecord } from '../mappers/skill-definition.mapper';
import { DexieRepository } from './base.repository';
import type { SkillDefinitionRepository } from './interfaces';

export class DexieSkillDefinitionRepository
  extends DexieRepository<SkillDefinitionRecord>
  implements SkillDefinitionRepository
{
  async get(id: string): Promise<SkillDefinition | undefined> {
    const record = await this.table.get(id);
    return record ? fromSkillDefinitionRecord(record) : undefined;
  }

  async getAll(): Promise<SkillDefinition[]> {
    const records = await this.table.toArray();
    return records.map(fromSkillDefinitionRecord);
  }

  async put(entity: SkillDefinition): Promise<string> {
    return this.table.put(toSkillDefinitionRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: SkillDefinition[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toSkillDefinitionRecord), { allKeys: true }) as Promise<string[]>;
  }

  async getBySlug(workspaceId: string, slug: string): Promise<SkillDefinition | undefined> {
    const record = await this.table.where('[workspaceId+slug]').equals([workspaceId, slug]).first();
    return record ? fromSkillDefinitionRecord(record) : undefined;
  }

  async getBySourceType(type: SkillSourceType): Promise<SkillDefinition[]> {
    const records = await this.table.where('sourceType').equals(type).toArray();
    return records.map(fromSkillDefinitionRecord);
  }

  async getByLifecycleStatus(status: SkillDefinitionLifecycleStatus): Promise<SkillDefinition[]> {
    const records = await this.table.where('lifecycleStatus').equals(status).toArray();
    return records.map(fromSkillDefinitionRecord);
  }

  async existsBySlug(workspaceId: string, slug: string): Promise<boolean> {
    const count = await this.table.where('[workspaceId+slug]').equals([workspaceId, slug]).count();
    return count > 0;
  }

  async archive(workspaceId: string, id: string, archivedAt: string): Promise<void> {
    const record = await this.table.get(id);
    if (record && record.workspaceId === workspaceId) {
      await this.table.put({
        ...record,
        lifecycleStatus: 'archived' as const,
        archivedAt,
        updatedAt: archivedAt,
      });
    }
  }

  async listByWorkspace(workspaceId: string): Promise<SkillDefinition[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.map(fromSkillDefinitionRecord);
  }
}
