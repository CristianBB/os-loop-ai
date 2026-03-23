import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieInstalledSkillRepository,
  DexieMarketplaceCachedMetaRepository,
} from '@/lib/db/repositories/marketplace.repository';
import type { InstalledSkillRecord, MarketplaceRepositorySkillRef } from '@/types';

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
    sourceRepositoryId: 'repo-official',
    sourceRepositoryUrl: 'https://github.com/example/skills',
    skillSlug: 'web-search',
    installedVersion: '1.0.0',
    latestVersion: null,
    installedAt: ts,
    lastCheckedAt: ts,
  };

  it('puts and gets by skillId', async () => {
    await repo.put(record);
    const result = await repo.get(record.skillId);
    expect(result).toBeDefined();
    expect(result!.skillSlug).toBe('web-search');
  });

  it('getBySkillSlug returns matching record', async () => {
    await repo.put(record);
    const result = await repo.getBySkillSlug('web-search', 'repo-official');
    expect(result).toBeDefined();
    expect(result!.skillId).toBe(record.skillId);
  });

  it('getBySkillSlug returns undefined for non-existent', async () => {
    const result = await repo.getBySkillSlug('non-existent', 'repo-official');
    expect(result).toBeUndefined();
  });

  it('getBySourceRepositoryId returns matching records', async () => {
    await repo.put(record);
    const results = await repo.getBySourceRepositoryId('repo-official');
    expect(results).toHaveLength(1);
    expect(results[0].skillId).toBe(record.skillId);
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

  const meta: MarketplaceRepositorySkillRef = {
    sourceRepositoryId: 'repo-official',
    sourceRepositoryLabel: 'Official',
    sourceRepositoryUrl: 'https://github.com/example/skills',
    skillSlug: 'web-search',
    folderPath: 'skills/web-search',
    version: '1.0.0',
    title: 'Web Search',
    shortDescription: 'Search the web',
    tags: ['search'],
    publisher: { name: 'dev' },
    trust: { isOfficial: true, securityStatus: 'audited', repositoryStars: 120, lastCommitAt: null },
    compatibility: { status: 'compatible', warnings: [] },
    manifestResolved: true,
    declarativeArtifactResolved: false,
  };

  it('puts and gets cached metadata', async () => {
    await repo.put(meta);
    const all = await repo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].title).toBe('Web Search');
  });

  it('getAll returns all cached metadata', async () => {
    const meta2: MarketplaceRepositorySkillRef = {
      ...meta,
      skillSlug: 'calculator',
      title: 'Calculator',
      folderPath: 'skills/calculator',
    };
    await repo.bulkPut([meta, meta2]);
    const all = await repo.getAll();
    expect(all).toHaveLength(2);
  });
});
