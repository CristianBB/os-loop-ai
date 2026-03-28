import type { UUIDv7 } from '@/types';
import type { SkillWorkspaceArtifact, SkillWorkspaceArtifactStatus } from '@/types/skill-workspace';
import type { SkillWorkspaceArtifactRecord } from '../records/skill-workspace-records';
import { toSkillWorkspaceArtifactRecord, fromSkillWorkspaceArtifactRecord } from '../mappers/skill-workspace.mapper';
import { DexieRepository } from './base.repository';
import type { SkillWorkspaceArtifactRepository } from './interfaces';

export class DexieSkillWorkspaceArtifactRepository
  extends DexieRepository<SkillWorkspaceArtifactRecord>
  implements SkillWorkspaceArtifactRepository
{
  async get(id: string): Promise<SkillWorkspaceArtifact | undefined> {
    const record = await this.table.get(id);
    return record ? fromSkillWorkspaceArtifactRecord(record) : undefined;
  }

  async getAll(): Promise<SkillWorkspaceArtifact[]> {
    const records = await this.table.toArray();
    return records.map(fromSkillWorkspaceArtifactRecord);
  }

  async put(entity: SkillWorkspaceArtifact): Promise<string> {
    return this.table.put(toSkillWorkspaceArtifactRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: SkillWorkspaceArtifact[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toSkillWorkspaceArtifactRecord), { allKeys: true }) as Promise<string[]>;
  }

  async getByWorkspaceId(workspaceId: UUIDv7): Promise<SkillWorkspaceArtifact[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.map(fromSkillWorkspaceArtifactRecord);
  }

  async getByStatus(status: SkillWorkspaceArtifactStatus): Promise<SkillWorkspaceArtifact[]> {
    const records = await this.table.where('status').equals(status).toArray();
    return records.map(fromSkillWorkspaceArtifactRecord);
  }

  async getBySkillId(skillId: UUIDv7): Promise<SkillWorkspaceArtifact[]> {
    const records = await this.table.where('skillId').equals(skillId).toArray();
    return records.map(fromSkillWorkspaceArtifactRecord);
  }
}
