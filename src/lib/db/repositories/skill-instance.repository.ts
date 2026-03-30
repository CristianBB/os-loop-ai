import type { UUIDv7 } from '@/types';
import type { SkillInstance, SkillInstanceStatus } from '@/types/skill-instance';
import type { SkillInstanceRecord } from '../records/skill-records';
import { toSkillInstanceRecord, fromSkillInstanceRecord } from '../mappers/skill-instance.mapper';
import { DexieRepository } from './base.repository';
import type { SkillInstanceRepository } from './interfaces';

export class DexieSkillInstanceRepository
  extends DexieRepository<SkillInstanceRecord>
  implements SkillInstanceRepository
{
  async get(id: string): Promise<SkillInstance | undefined> {
    const record = await this.table.get(id);
    return record ? fromSkillInstanceRecord(record) : undefined;
  }

  async getAll(): Promise<SkillInstance[]> {
    const records = await this.table.toArray();
    return records.map(fromSkillInstanceRecord);
  }

  async put(entity: SkillInstance): Promise<string> {
    return this.table.put(toSkillInstanceRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: SkillInstance[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toSkillInstanceRecord), { allKeys: true }) as Promise<string[]>;
  }

  async getByDefinitionId(definitionId: UUIDv7): Promise<SkillInstance[]> {
    const records = await this.table.where('skillDefinitionId').equals(definitionId).toArray();
    return records.map(fromSkillInstanceRecord);
  }

  async getByInstanceKey(workspaceId: string, key: string): Promise<SkillInstance | undefined> {
    const record = await this.table.where('[workspaceId+instanceKey]').equals([workspaceId, key]).first();
    return record ? fromSkillInstanceRecord(record) : undefined;
  }

  async getByStatus(status: SkillInstanceStatus): Promise<SkillInstance[]> {
    const records = await this.table.where('status').equals(status).toArray();
    return records.map(fromSkillInstanceRecord);
  }

  async getDefaults(): Promise<SkillInstance[]> {
    const records = await this.table.filter((inst) => inst.isDefault === true).toArray();
    return records.map(fromSkillInstanceRecord);
  }

  async listByWorkspace(workspaceId: string): Promise<SkillInstance[]> {
    const records = await this.table.filter((i) => i.workspaceId === workspaceId).toArray();
    return records.map(fromSkillInstanceRecord);
  }

  async listBySkillDefinition(workspaceId: string, skillDefinitionId: string): Promise<SkillInstance[]> {
    const records = await this.table
      .where('skillDefinitionId')
      .equals(skillDefinitionId)
      .filter((i) => i.workspaceId === workspaceId)
      .toArray();
    return records.map(fromSkillInstanceRecord);
  }

  async archive(workspaceId: string, id: string, archivedAt: string): Promise<void> {
    const record = await this.table.get(id);
    if (record && record.workspaceId === workspaceId) {
      await this.table.put({
        ...record,
        status: 'archived' as const,
        archivedAt,
        updatedAt: archivedAt,
      });
    }
  }

  async existsByInstanceKey(workspaceId: string, instanceKey: string): Promise<boolean> {
    const count = await this.table.where('[workspaceId+instanceKey]').equals([workspaceId, instanceKey]).count();
    return count > 0;
  }

  async unsetDefaultForSkillDefinition(workspaceId: string, skillDefinitionId: string): Promise<void> {
    const records = await this.table
      .where('skillDefinitionId')
      .equals(skillDefinitionId)
      .filter((i) => i.workspaceId === workspaceId && i.isDefault === true)
      .toArray();
    for (const record of records) {
      await this.table.put({ ...record, isDefault: false, updatedAt: new Date().toISOString() });
    }
  }
}
