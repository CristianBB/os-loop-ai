import type { UUIDv7 } from '@/types';
import type { SecretBinding } from '@/types/secret-binding';
import type { SecretBindingRecord } from '../records/skill-records';
import { toSecretBindingRecord, fromSecretBindingRecord } from '../mappers/secret-binding.mapper';
import { DexieRepository } from './base.repository';
import type { SecretBindingRepository } from './interfaces';

export class DexieSecretBindingRepository
  extends DexieRepository<SecretBindingRecord>
  implements SecretBindingRepository
{
  async get(id: string): Promise<SecretBinding | undefined> {
    const record = await this.table.get(id);
    return record ? fromSecretBindingRecord(record) : undefined;
  }

  async getAll(): Promise<SecretBinding[]> {
    const records = await this.table.toArray();
    return records.map(fromSecretBindingRecord);
  }

  async put(entity: SecretBinding): Promise<string> {
    return this.table.put(toSecretBindingRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: SecretBinding[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toSecretBindingRecord), { allKeys: true }) as Promise<string[]>;
  }

  async getByInstanceId(instanceId: UUIDv7): Promise<SecretBinding[]> {
    const records = await this.table.where('skillInstanceId').equals(instanceId).toArray();
    return records.map(fromSecretBindingRecord);
  }

  async getByRequirementKey(instanceId: UUIDv7, key: string): Promise<SecretBinding | undefined> {
    const record = await this.table
      .where('skillInstanceId')
      .equals(instanceId)
      .filter((b) => b.requirementKey === key)
      .first();
    return record ? fromSecretBindingRecord(record) : undefined;
  }

  async listBySkillInstance(workspaceId: string, skillInstanceId: string): Promise<SecretBinding[]> {
    const records = await this.table
      .where('skillInstanceId')
      .equals(skillInstanceId)
      .filter((b) => b.workspaceId === workspaceId)
      .toArray();
    return records.map(fromSecretBindingRecord);
  }

  async upsert(binding: SecretBinding): Promise<void> {
    await this.table.put(toSecretBindingRecord(binding));
  }

  async deleteByRequirementKey(workspaceId: string, skillInstanceId: string, requirementKey: string): Promise<void> {
    const record = await this.table
      .where('skillInstanceId')
      .equals(skillInstanceId)
      .filter((b) => b.workspaceId === workspaceId && b.requirementKey === requirementKey)
      .first();
    if (record) {
      await this.table.delete(record.id);
    }
  }

  async deleteBySkillInstance(workspaceId: string, skillInstanceId: string): Promise<void> {
    const records = await this.table
      .where('skillInstanceId')
      .equals(skillInstanceId)
      .filter((b) => b.workspaceId === workspaceId)
      .toArray();
    const ids = records.map((b) => b.id);
    await this.table.bulkDelete(ids);
  }
}
