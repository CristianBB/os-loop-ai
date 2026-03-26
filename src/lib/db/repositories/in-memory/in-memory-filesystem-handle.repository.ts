import type { UUIDv7, FilesystemHandleRecord } from '@/types';
import { InMemoryRepository } from './in-memory-repository';
import type { FilesystemHandleRepository } from '../interfaces';

export class InMemoryFilesystemHandleRepository
  extends InMemoryRepository<FilesystemHandleRecord>
  implements FilesystemHandleRepository
{
  async getBySkillId(skillId: UUIDv7): Promise<FilesystemHandleRecord[]> {
    return [...this.store.values()].filter((r) =>
      r.grantedToSkillIds.includes(skillId),
    );
  }

  async grantToSkill(handleId: UUIDv7, skillId: UUIDv7): Promise<void> {
    const record = this.store.get(handleId);
    if (!record) return;
    if (record.grantedToSkillIds.includes(skillId)) return;
    this.store.set(handleId, {
      ...record,
      grantedToSkillIds: [...record.grantedToSkillIds, skillId],
    });
  }

  async revokeFromSkill(handleId: UUIDv7, skillId: UUIDv7): Promise<void> {
    const record = this.store.get(handleId);
    if (!record) return;
    this.store.set(handleId, {
      ...record,
      grantedToSkillIds: record.grantedToSkillIds.filter((id) => id !== skillId),
    });
  }

  async deleteBySkillId(skillId: UUIDv7): Promise<void> {
    for (const [id, record] of this.store) {
      if (!record.grantedToSkillIds.includes(skillId)) continue;
      if (record.grantedToSkillIds.length === 1) {
        this.store.delete(id);
      } else {
        this.store.set(id, {
          ...record,
          grantedToSkillIds: record.grantedToSkillIds.filter((s) => s !== skillId),
        });
      }
    }
  }
}
