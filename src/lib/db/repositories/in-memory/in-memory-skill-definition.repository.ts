import type { UUIDv7, IsoDateString, SkillSourceType } from '@/types';
import type { SkillDefinition, SkillDefinitionLifecycleStatus } from '@/types/skill-definition';
import type { SkillDefinitionRepository } from '../interfaces';
import { InMemoryRepository } from './in-memory-repository';

export class InMemorySkillDefinitionRepository
  extends InMemoryRepository<SkillDefinition>
  implements SkillDefinitionRepository
{
  async getBySlug(workspaceId: string, slug: string): Promise<SkillDefinition | undefined> {
    for (const def of this.store.values()) {
      if (def.workspaceId === workspaceId && def.slug === slug) {
        return def;
      }
    }
    return undefined;
  }

  async getBySourceType(type: SkillSourceType): Promise<SkillDefinition[]> {
    return [...this.store.values()].filter((def) => def.sourceType === type);
  }

  async getByLifecycleStatus(status: SkillDefinitionLifecycleStatus): Promise<SkillDefinition[]> {
    return [...this.store.values()].filter((def) => def.lifecycleStatus === status);
  }

  async existsBySlug(workspaceId: string, slug: string): Promise<boolean> {
    return (await this.getBySlug(workspaceId, slug)) !== undefined;
  }

  async archive(workspaceId: string, id: UUIDv7, archivedAt: IsoDateString): Promise<void> {
    const def = this.store.get(id);
    if (def && def.workspaceId === workspaceId) {
      this.store.set(id, {
        ...def,
        lifecycleStatus: 'archived',
        archivedAt,
        updatedAt: archivedAt,
      });
    }
  }

  async listByWorkspace(workspaceId: string): Promise<SkillDefinition[]> {
    return [...this.store.values()].filter((def) => def.workspaceId === workspaceId);
  }
}
