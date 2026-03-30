import type { UUIDv7 } from '@/types';
import type { SecretBinding } from '@/types/secret-binding';
import type { SecretBindingRepository } from '../interfaces';
import { InMemoryRepository } from './in-memory-repository';

export class InMemorySecretBindingRepository
  extends InMemoryRepository<SecretBinding>
  implements SecretBindingRepository
{
  async getByInstanceId(instanceId: UUIDv7): Promise<SecretBinding[]> {
    return [...this.store.values()].filter((b) => b.skillInstanceId === instanceId);
  }

  async getByRequirementKey(instanceId: UUIDv7, key: string): Promise<SecretBinding | undefined> {
    for (const binding of this.store.values()) {
      if (binding.skillInstanceId === instanceId && binding.requirementKey === key) {
        return binding;
      }
    }
    return undefined;
  }

  async listBySkillInstance(workspaceId: string, skillInstanceId: UUIDv7): Promise<SecretBinding[]> {
    return [...this.store.values()].filter(
      (b) => b.workspaceId === workspaceId && b.skillInstanceId === skillInstanceId,
    );
  }

  async upsert(binding: SecretBinding): Promise<void> {
    this.store.set(binding.id, binding);
  }

  async deleteByRequirementKey(
    workspaceId: string,
    skillInstanceId: UUIDv7,
    requirementKey: string,
  ): Promise<void> {
    for (const [id, binding] of this.store.entries()) {
      if (
        binding.workspaceId === workspaceId &&
        binding.skillInstanceId === skillInstanceId &&
        binding.requirementKey === requirementKey
      ) {
        this.store.delete(id);
        return;
      }
    }
  }

  async deleteBySkillInstance(workspaceId: string, skillInstanceId: UUIDv7): Promise<void> {
    for (const [id, binding] of this.store.entries()) {
      if (binding.workspaceId === workspaceId && binding.skillInstanceId === skillInstanceId) {
        this.store.delete(id);
      }
    }
  }
}
