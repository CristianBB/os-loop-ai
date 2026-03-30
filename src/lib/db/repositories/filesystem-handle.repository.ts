import type { UUIDv7, FilesystemHandleRecord } from '@/types';
import { DexieRepository } from './base.repository';
import type { FilesystemHandleRepository } from './interfaces';

export class DexieFilesystemHandleRepository
  extends DexieRepository<FilesystemHandleRecord>
  implements FilesystemHandleRepository
{
  async getBySkillId(skillId: UUIDv7): Promise<FilesystemHandleRecord[]> {
    return this.table.where('grantedToSkillIds').equals(skillId).toArray();
  }

  async grantToSkill(handleId: UUIDv7, skillId: UUIDv7): Promise<void> {
    const record = await this.table.get(handleId);
    if (!record) return;
    if (record.grantedToSkillIds.includes(skillId)) return;
    await this.table.update(handleId, {
      grantedToSkillIds: [...record.grantedToSkillIds, skillId],
    });
  }

  async revokeFromSkill(handleId: UUIDv7, skillId: UUIDv7): Promise<void> {
    const record = await this.table.get(handleId);
    if (!record) return;
    await this.table.update(handleId, {
      grantedToSkillIds: record.grantedToSkillIds.filter((id) => id !== skillId),
    });
  }

  async deleteBySkillId(skillId: UUIDv7): Promise<void> {
    const records = await this.getBySkillId(skillId);
    const toDelete = records.filter(
      (r) => r.grantedToSkillIds.length === 1 && r.grantedToSkillIds[0] === skillId,
    );
    if (toDelete.length > 0) {
      await this.table.bulkDelete(toDelete.map((r) => r.id));
    }
    const toUpdate = records.filter(
      (r) => r.grantedToSkillIds.length > 1 && r.grantedToSkillIds.includes(skillId),
    );
    for (const record of toUpdate) {
      await this.table.update(record.id, {
        grantedToSkillIds: record.grantedToSkillIds.filter((id) => id !== skillId),
      });
    }
  }
}
