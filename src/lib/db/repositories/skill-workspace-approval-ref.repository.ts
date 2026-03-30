import type { UUIDv7 } from '@/types';
import type { SkillWorkspaceApprovalRef } from '@/types/skill-workspace';
import type { SkillWorkspaceApprovalRefRecord } from '../records/skill-workspace-records';
import { toSkillWorkspaceApprovalRefRecord, fromSkillWorkspaceApprovalRefRecord } from '../mappers/skill-workspace.mapper';
import { DexieRepository } from './base.repository';
import type { SkillWorkspaceApprovalRefRepository } from './interfaces';

export class DexieSkillWorkspaceApprovalRefRepository
  extends DexieRepository<SkillWorkspaceApprovalRefRecord>
  implements SkillWorkspaceApprovalRefRepository
{
  async get(id: string): Promise<SkillWorkspaceApprovalRef | undefined> {
    const record = await this.table.get(id);
    return record ? fromSkillWorkspaceApprovalRefRecord(record) : undefined;
  }

  async getAll(): Promise<SkillWorkspaceApprovalRef[]> {
    const records = await this.table.toArray();
    return records.map(fromSkillWorkspaceApprovalRefRecord);
  }

  async put(entity: SkillWorkspaceApprovalRef): Promise<string> {
    return this.table.put(toSkillWorkspaceApprovalRefRecord(entity)) as Promise<string>;
  }

  async bulkPut(entities: SkillWorkspaceApprovalRef[]): Promise<string[]> {
    return this.table.bulkPut(entities.map(toSkillWorkspaceApprovalRefRecord), { allKeys: true }) as Promise<string[]>;
  }

  async getByWorkspaceId(workspaceId: UUIDv7): Promise<SkillWorkspaceApprovalRef[]> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    return records.map(fromSkillWorkspaceApprovalRefRecord);
  }

  async getByApprovalId(approvalId: UUIDv7): Promise<SkillWorkspaceApprovalRef[]> {
    const records = await this.table.where('approvalId').equals(approvalId).toArray();
    return records.map(fromSkillWorkspaceApprovalRefRecord);
  }
}
