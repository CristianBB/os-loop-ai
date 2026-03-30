import type { UUIDv7 } from '@/types';
import type { SkillVersion, SkillVersionStatus } from '@/types/skill-version';
import type { SkillVersionRecord } from '../records/skill-records';
import { toSkillVersionRecord, fromSkillVersionRecord } from '../mappers/skill-version.mapper';
import { DexieRepository } from './base.repository';
import type { SkillVersionRepository } from './interfaces';

export class DexieSkillVersionRepository
  extends DexieRepository<SkillVersionRecord>
  implements SkillVersionRepository
{
  async get(id: string): Promise<SkillVersion | undefined> {
    const record = await this.table.get(id);
    return record ? fromSkillVersionRecord(record) : undefined;
  }

  async getAll(): Promise<SkillVersion[]> {
    const records = await this.table.toArray();
    return records.map(fromSkillVersionRecord);
  }

  async put(entity: SkillVersion): Promise<string> {
    return this.table.put(toSkillVersionRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: SkillVersion[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toSkillVersionRecord), { allKeys: true }) as Promise<string[]>;
  }

  async getByDefinitionId(definitionId: UUIDv7): Promise<SkillVersion[]> {
    const records = await this.table.where('skillDefinitionId').equals(definitionId).toArray();
    return records.map(fromSkillVersionRecord);
  }

  async getLatestByDefinitionId(definitionId: UUIDv7): Promise<SkillVersion | undefined> {
    const versions = await this.getByDefinitionId(definitionId);
    if (versions.length === 0) return undefined;

    return versions.reduce((latest, v) => {
      return compareSemver(v.version, latest.version) > 0 ? v : latest;
    });
  }

  async getByStatus(status: SkillVersionStatus): Promise<SkillVersion[]> {
    const records = await this.table.where('status').equals(status).toArray();
    return records.map(fromSkillVersionRecord);
  }

  async getByVersion(workspaceId: string, skillDefinitionId: string, version: string): Promise<SkillVersion | undefined> {
    const record = await this.table
      .where('[workspaceId+skillDefinitionId+version]')
      .equals([workspaceId, skillDefinitionId, version])
      .first();
    return record ? fromSkillVersionRecord(record) : undefined;
  }

  async listBySkillDefinition(workspaceId: string, skillDefinitionId: string): Promise<SkillVersion[]> {
    const records = await this.table
      .where('skillDefinitionId')
      .equals(skillDefinitionId)
      .filter((v) => v.workspaceId === workspaceId)
      .toArray();
    return records.map(fromSkillVersionRecord);
  }

  async updateStatus(workspaceId: string, id: string, status: SkillVersionStatus): Promise<void> {
    const record = await this.table.get(id);
    if (record && record.workspaceId === workspaceId) {
      await this.table.put({ ...record, status, updatedAt: new Date().toISOString() });
    }
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}
