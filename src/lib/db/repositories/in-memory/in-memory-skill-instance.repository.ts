import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillInstance, SkillInstanceStatus } from '@/types/skill-instance';
import type { SkillInstanceRepository } from '../interfaces';
import { InMemoryRepository } from './in-memory-repository';

export class InMemorySkillInstanceRepository
  extends InMemoryRepository<SkillInstance>
  implements SkillInstanceRepository
{
  async getByDefinitionId(definitionId: UUIDv7): Promise<SkillInstance[]> {
    return [...this.store.values()].filter((i) => i.skillDefinitionId === definitionId);
  }

  async getByInstanceKey(workspaceId: string, key: string): Promise<SkillInstance | undefined> {
    for (const instance of this.store.values()) {
      if (instance.workspaceId === workspaceId && instance.instanceKey === key) {
        return instance;
      }
    }
    return undefined;
  }

  async getByStatus(status: SkillInstanceStatus): Promise<SkillInstance[]> {
    return [...this.store.values()].filter((i) => i.status === status);
  }

  async getDefaults(): Promise<SkillInstance[]> {
    return [...this.store.values()].filter((i) => i.isDefault === true);
  }

  async listByWorkspace(workspaceId: string): Promise<SkillInstance[]> {
    return [...this.store.values()].filter((i) => i.workspaceId === workspaceId);
  }

  async listBySkillDefinition(workspaceId: string, skillDefinitionId: UUIDv7): Promise<SkillInstance[]> {
    return [...this.store.values()].filter(
      (i) => i.workspaceId === workspaceId && i.skillDefinitionId === skillDefinitionId,
    );
  }

  async archive(workspaceId: string, id: UUIDv7, archivedAt: IsoDateString): Promise<void> {
    const instance = this.store.get(id);
    if (instance && instance.workspaceId === workspaceId) {
      this.store.set(id, {
        ...instance,
        status: 'archived',
        archivedAt,
        updatedAt: archivedAt,
      });
    }
  }

  async existsByInstanceKey(workspaceId: string, instanceKey: string): Promise<boolean> {
    return (await this.getByInstanceKey(workspaceId, instanceKey)) !== undefined;
  }

  async unsetDefaultForSkillDefinition(workspaceId: string, skillDefinitionId: UUIDv7): Promise<void> {
    for (const [id, instance] of this.store.entries()) {
      if (
        instance.workspaceId === workspaceId &&
        instance.skillDefinitionId === skillDefinitionId &&
        instance.isDefault === true
      ) {
        this.store.set(id, {
          ...instance,
          isDefault: false,
          updatedAt: new Date().toISOString() as IsoDateString,
        });
      }
    }
  }
}
