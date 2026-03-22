import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieInstalledSkillRepository,
  DexieMarketplaceCachedMetaRepository,
} from '@/lib/db/repositories/marketplace.repository';
import type { InstalledSkillRecord, MarketplaceSkillRef } from '@/types';

describe('DexieInstalledSkillRepository', () => {
  let db: AppDatabase;
  let repo: DexieInstalledSkillRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieInstalledSkillRepository(db.installedSkillRecords);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const record: InstalledSkillRecord = {
    skillId: makeId(1),
    marketplaceId: 'mp-search-1',
    installedVersion: '1.0.0',
    latestVersion: null,
    installedAt: ts,
    lastCheckedAt: ts,
  };

  it('puts and gets by skillId', async () => {
    await repo.put(record);
    const result = await repo.get(record.skillId);
    expect(result).toBeDefined();
    expect(result!.marketplaceId).toBe('mp-search-1');
  });

  it('getByMarketplaceId returns matching record', async () => {
    await repo.put(record);
    const result = await repo.getByMarketplaceId('mp-search-1');
    expect(result).toBeDefined();
    expect(result!.skillId).toBe(record.skillId);
  });

  it('getByMarketplaceId returns undefined for non-existent', async () => {
    const result = await repo.getByMarketplaceId('non-existent');
    expect(result).toBeUndefined();
  });
});

describe('DexieMarketplaceCachedMetaRepository', () => {
  let db: AppDatabase;
  let repo: DexieMarketplaceCachedMetaRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieMarketplaceCachedMetaRepository(db.marketplaceCachedMeta);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const meta: MarketplaceSkillRef = {
    marketplaceId: 'mp-1',
    name: 'Web Search',
    description: 'Search the web',
    version: '1.0.0',
    author: 'dev',
  };

  it('puts and gets by marketplaceId', async () => {
    await repo.put(meta);
    const result = await repo.get('mp-1');
    expect(result).toBeDefined();
    expect(result!.name).toBe('Web Search');
  });

  it('getAll returns all cached metadata', async () => {
    const meta2: MarketplaceSkillRef = { ...meta, marketplaceId: 'mp-2', name: 'Calculator' };
    await repo.bulkPut([meta, meta2]);
    const all = await repo.getAll();
    expect(all).toHaveLength(2);
  });
});
