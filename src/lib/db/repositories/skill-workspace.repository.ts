import type { UUIDv7 } from '@/types';
import type { SkillWorkspace, SkillWorkspaceStatus } from '@/types/skill-workspace';
import type { SkillWorkspaceRecord } from '../records/skill-workspace-records';
import { toSkillWorkspaceRecord, fromSkillWorkspaceRecord } from '../mappers/skill-workspace.mapper';
import { DexieRepository } from './base.repository';
import type { SkillWorkspaceRepository } from './interfaces';
import { ConflictError } from '@/lib/workspace-run/errors';

export class DexieSkillWorkspaceRepository
  extends DexieRepository<SkillWorkspaceRecord>
  implements SkillWorkspaceRepository
{
  async get(id: string): Promise<SkillWorkspace | undefined> {
    const record = await this.table.get(id);
    return record ? fromSkillWorkspaceRecord(record) : undefined;
  }

  async getAll(): Promise<SkillWorkspace[]> {
    const records = await this.table.toArray();
    return records.map(fromSkillWorkspaceRecord);
  }

  async put(entity: SkillWorkspace): Promise<string> {
    const record = toSkillWorkspaceRecord(entity);

    if (record.lockVersion > 0) {
      const existing = await this.table.get(record.id);
      if (existing && existing.lockVersion !== record.lockVersion) {
        throw new ConflictError(record.id);
      }
    }

    const updated = { ...record, lockVersion: record.lockVersion + 1 };
    return this.table.put(updated) as Promise<string>;
  }

  async bulkPut(entities: SkillWorkspace[]): Promise<string[]> {
    const results: string[] = [];
    for (const entity of entities) {
      const id = await this.put(entity);
      results.push(id);
    }
    return results;
  }

  async getBySkillId(skillId: UUIDv7): Promise<SkillWorkspace[]> {
    const records = await this.table.where('skillId').equals(skillId).toArray();
    return records.map(fromSkillWorkspaceRecord);
  }

  async getByStatus(status: SkillWorkspaceStatus): Promise<SkillWorkspace[]> {
    const records = await this.table.where('status').equals(status).toArray();
    return records.map(fromSkillWorkspaceRecord);
  }

  async getByName(skillId: UUIDv7, name: string): Promise<SkillWorkspace | undefined> {
    const record = await this.table
      .where('skillId')
      .equals(skillId)
      .filter((r) => r.name === name)
      .first();
    return record ? fromSkillWorkspaceRecord(record) : undefined;
  }
}
