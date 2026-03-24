import type { UUIDv7, OAuthTokenRecord } from '@/types';
import { DexieRepository } from './base.repository';
import type { OAuthTokenRepository } from './interfaces';

export class DexieOAuthTokenRepository
  extends DexieRepository<OAuthTokenRecord>
  implements OAuthTokenRepository
{
  async getBySkillAndProvider(skillId: UUIDv7, providerId: string): Promise<OAuthTokenRecord | undefined> {
    const compositeId = `${skillId}:${providerId}`;
    return this.table.get(compositeId);
  }

  async getBySkillId(skillId: UUIDv7): Promise<OAuthTokenRecord[]> {
    return this.table.where('skillId').equals(skillId).toArray();
  }

  async deleteBySkillId(skillId: UUIDv7): Promise<void> {
    const records = await this.getBySkillId(skillId);
    await this.table.bulkDelete(records.map((r) => r.id));
  }
}
