import type { InstalledSkillRecord, MarketplaceSkillRef, SkillUpdateRecord, UUIDv7 } from '@/types';
import { DexieRepository } from './base.repository';
import type {
  InstalledSkillRepository,
  MarketplaceCachedMetaRepository,
  SkillUpdateRecordRepository,
} from './interfaces';

export class DexieInstalledSkillRepository
  extends DexieRepository<InstalledSkillRecord>
  implements InstalledSkillRepository
{
  async getByMarketplaceId(id: string): Promise<InstalledSkillRecord | undefined> {
    return this.table.where('marketplaceId').equals(id).first();
  }
}

export class DexieMarketplaceCachedMetaRepository
  extends DexieRepository<MarketplaceSkillRef>
  implements MarketplaceCachedMetaRepository {}

export class DexieSkillUpdateRecordRepository
  extends DexieRepository<SkillUpdateRecord>
  implements SkillUpdateRecordRepository
{
  async getBySkillId(skillId: UUIDv7): Promise<SkillUpdateRecord[]> {
    return this.table.where('skillId').equals(skillId).toArray();
  }
}
