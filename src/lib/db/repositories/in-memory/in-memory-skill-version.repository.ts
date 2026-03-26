import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillVersion, SkillVersionStatus } from '@/types/skill-version';
import type { SkillVersionRepository } from '../interfaces';
import { InMemoryRepository } from './in-memory-repository';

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

export class InMemorySkillVersionRepository
  extends InMemoryRepository<SkillVersion>
  implements SkillVersionRepository
{
  async getByDefinitionId(definitionId: UUIDv7): Promise<SkillVersion[]> {
    return [...this.store.values()].filter((v) => v.skillDefinitionId === definitionId);
  }

  async getLatestByDefinitionId(definitionId: UUIDv7): Promise<SkillVersion | undefined> {
    const versions = await this.getByDefinitionId(definitionId);
    if (versions.length === 0) return undefined;
    return versions.reduce((latest, v) => {
      return compareSemver(v.version, latest.version) > 0 ? v : latest;
    });
  }

  async getByStatus(status: SkillVersionStatus): Promise<SkillVersion[]> {
    return [...this.store.values()].filter((v) => v.status === status);
  }

  async getByVersion(
    workspaceId: string,
    skillDefinitionId: UUIDv7,
    version: string,
  ): Promise<SkillVersion | undefined> {
    for (const v of this.store.values()) {
      if (
        v.workspaceId === workspaceId &&
        v.skillDefinitionId === skillDefinitionId &&
        v.version === version
      ) {
        return v;
      }
    }
    return undefined;
  }

  async listBySkillDefinition(workspaceId: string, skillDefinitionId: UUIDv7): Promise<SkillVersion[]> {
    return [...this.store.values()].filter(
      (v) => v.workspaceId === workspaceId && v.skillDefinitionId === skillDefinitionId,
    );
  }

  async updateStatus(workspaceId: string, id: UUIDv7, status: SkillVersionStatus): Promise<void> {
    const version = this.store.get(id);
    if (version && version.workspaceId === workspaceId) {
      this.store.set(id, {
        ...version,
        status,
        updatedAt: new Date().toISOString() as IsoDateString,
      });
    }
  }
}
