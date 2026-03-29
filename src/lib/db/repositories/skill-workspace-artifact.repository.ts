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

  async getVersionChain(artifactId: UUIDv7): Promise<SkillWorkspaceArtifact[]> {
    const chain: SkillWorkspaceArtifact[] = [];
    let currentId: UUIDv7 | null = artifactId;

    while (currentId) {
      const record = await this.table.get(currentId);
      if (!record) break;
      const artifact = fromSkillWorkspaceArtifactRecord(record);
      chain.push(artifact);
      currentId = artifact.parentArtifactId;
    }

    return chain.reverse(); // oldest-first
  }

  async getLatestVersion(workspaceId: UUIDv7, type: string): Promise<SkillWorkspaceArtifact | undefined> {
    const records = await this.table.where('workspaceId').equals(workspaceId).toArray();
    const matching = records
      .filter(r => r.type === type && r.status !== 'superseded')
      .map(fromSkillWorkspaceArtifactRecord)
      .sort((a, b) => b.version - a.version);
    return matching[0];
  }

  async supersede(currentId: UUIDv7, newArtifact: SkillWorkspaceArtifact): Promise<SkillWorkspaceArtifact> {
    const currentRecord = await this.table.get(currentId);
    if (!currentRecord) {
      throw new Error(`Artifact not found: ${currentId}`);
    }
    if (currentRecord.status === 'superseded') {
      throw new Error(`Artifact ${currentId} is already superseded`);
    }

    const current = fromSkillWorkspaceArtifactRecord(currentRecord);
    const superseded: SkillWorkspaceArtifact = { ...current, status: 'superseded' };
    const created: SkillWorkspaceArtifact = {
      ...newArtifact,
      parentArtifactId: currentId,
      version: current.version + 1,
    };

    await this.bulkPut([superseded, created]);
    return created;
  }
}
