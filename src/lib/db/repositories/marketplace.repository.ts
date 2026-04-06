import type { InstalledSkillRecord, MarketplaceRepositorySkillRef, MarketplaceRepositorySource, MarketplaceSkillEmbeddingCache, RepositorySourceKind, SkillUpdateRecord, UUIDv7 } from '@/types';
import { DexieRepository } from './base.repository';
import type {
  InstalledSkillRepository,
  MarketplaceCachedMetaRepository,
  MarketplaceSkillEmbeddingCacheRepository,
  RepositorySourceRepository,
  SkillUpdateRecordRepository,
} from './interfaces';

export class DexieInstalledSkillRepository
  extends DexieRepository<InstalledSkillRecord>
  implements InstalledSkillRepository
{
  async getBySkillSlug(slug: string, sourceRepositoryId: string): Promise<InstalledSkillRecord | undefined> {
    return this.table
      .where({ skillSlug: slug, sourceRepositoryId })
      .first();
  }

  async getBySourceRepositoryId(id: string): Promise<InstalledSkillRecord[]> {
    return this.table.where('sourceRepositoryId').equals(id).toArray();
  }
}

export class DexieMarketplaceCachedMetaRepository
  extends DexieRepository<MarketplaceRepositorySkillRef>
  implements MarketplaceCachedMetaRepository {}

export class DexieSkillUpdateRecordRepository
  extends DexieRepository<SkillUpdateRecord>
  implements SkillUpdateRecordRepository
{
  async getBySkillId(skillId: UUIDv7): Promise<SkillUpdateRecord[]> {
    return this.table.where('skillId').equals(skillId).toArray();
  }
}

export class DexieMarketplaceSkillEmbeddingCacheRepository
  extends DexieRepository<MarketplaceSkillEmbeddingCache>
  implements MarketplaceSkillEmbeddingCacheRepository
{
  async getBySourceRepository(sourceRepositoryId: string): Promise<MarketplaceSkillEmbeddingCache[]> {
    return this.table.where('sourceRepositoryId').equals(sourceRepositoryId).toArray();
  }
}

export class DexieRepositorySourceRepository
  extends DexieRepository<MarketplaceRepositorySource>
  implements RepositorySourceRepository
{
  async getByUrl(url: string): Promise<MarketplaceRepositorySource | undefined> {
    return this.table.where('remoteUrl').equals(url).first();
  }

  async getEnabled(): Promise<MarketplaceRepositorySource[]> {
    return this.table.where('enabled').equals(1).toArray();
  }

  async getByKind(kind: RepositorySourceKind): Promise<MarketplaceRepositorySource[]> {
    return this.table.where('kind').equals(kind).toArray();
  }
}
