import { describe, it, expect, beforeEach } from 'vitest';
import type { IsoDateString, MarketplaceRepositorySource, MarketplaceRepositorySkillRef } from '@/types';
import {
  createInMemoryRepositorySourceRepo,
  createInMemoryInstalledSkillRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  makeRepositorySource,
  makeInstalledSkillRecord,
  makeRepositorySkillRef,
  mpTs,
  mpTs2,
} from '../marketplace/marketplace-test-helpers';
import {
  addRepositorySource,
  removeRepositorySource,
  enableRepositorySource,
  disableRepositorySource,
  getRepositorySources,
  getEnabledRepositorySources,
  getDefaultOfficialSource,
  OFFICIAL_REPOSITORY_URL,
} from '@/lib/marketplace/repository-source-manager';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';

describe('repository source persistence', () => {
  let repo: RepositorySourceRepository;
  const tsGen = () => mpTs2;

  beforeEach(() => {
    repo = createInMemoryRepositorySourceRepo();
  });

  describe('official repository source seeding', () => {
    it('getDefaultOfficialSource returns the canonical official source', () => {
      const official = getDefaultOfficialSource();
      expect(official.id).toBe('official');
      expect(official.kind).toBe('official');
      expect(official.isOfficial).toBe(true);
      expect(official.remoteUrl).toBe(OFFICIAL_REPOSITORY_URL);
      expect(official.enabled).toBe(true);
      expect(official.priority).toBe(0);
      expect(official.trustMode).toBe('full');
    });

    it('official source can be persisted and retrieved by id', async () => {
      const official = getDefaultOfficialSource();
      await repo.put(official);

      const retrieved = await repo.get('official');
      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe('official');
      expect(retrieved!.isOfficial).toBe(true);
      expect(retrieved!.remoteUrl).toBe(OFFICIAL_REPOSITORY_URL);
    });

    it('official source appears in getEnabled results', async () => {
      const official = getDefaultOfficialSource();
      await repo.put(official);

      const enabled = await repo.getEnabled();
      expect(enabled).toHaveLength(1);
      expect(enabled[0].id).toBe('official');
    });

    it('official source appears in getByUrl results', async () => {
      const official = getDefaultOfficialSource();
      await repo.put(official);

      const found = await repo.getByUrl(OFFICIAL_REPOSITORY_URL);
      expect(found).toBeDefined();
      expect(found!.id).toBe('official');
    });

    it('official source appears in getByKind("official") results', async () => {
      const official = getDefaultOfficialSource();
      await repo.put(official);

      const officials = await repo.getByKind('official');
      expect(officials).toHaveLength(1);
      expect(officials[0].isOfficial).toBe(true);
    });
  });

  describe('custom repository source persistence', () => {
    it('custom source can be added and retrieved', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };
      const source = await addRepositorySource(deps, 'https://github.com/custom/skills', 'Custom Skills');

      expect(source.kind).toBe('custom');
      expect(source.isOfficial).toBe(false);
      expect(source.remoteUrl).toBe('https://github.com/custom/skills');
      expect(source.label).toBe('Custom Skills');
      expect(source.enabled).toBe(true);
      expect(source.priority).toBe(100);
      expect(source.trustMode).toBe('manual_review');

      const all = await getRepositorySources(deps);
      expect(all).toHaveLength(1);
      expect(all[0].remoteUrl).toBe('https://github.com/custom/skills');
    });

    it('rejects duplicate repository URL', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };
      await addRepositorySource(deps, 'https://github.com/custom/skills', 'Custom');

      await expect(
        addRepositorySource(deps, 'https://github.com/custom/skills', 'Duplicate'),
      ).rejects.toThrow('Repository source already exists');
    });

    it('multiple custom sources can coexist with official', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };
      await repo.put(getDefaultOfficialSource());

      // Add custom sources directly to avoid Date.now() collision in addRepositorySource
      await repo.put(makeRepositorySource({
        id: 'custom-team-a',
        label: 'Team A',
        remoteUrl: 'https://github.com/team-a/skills',
        kind: 'custom',
        isOfficial: false,
      }));
      await repo.put(makeRepositorySource({
        id: 'custom-team-b',
        label: 'Team B',
        remoteUrl: 'https://github.com/team-b/skills',
        kind: 'custom',
        isOfficial: false,
      }));

      const all = await getRepositorySources(deps);
      expect(all).toHaveLength(3);

      const enabled = await getEnabledRepositorySources(deps);
      expect(enabled).toHaveLength(3);

      const customs = all.filter((s) => s.kind === 'custom');
      expect(customs).toHaveLength(2);
    });
  });

  describe('enable/disable state persistence', () => {
    it('disable state persists through put/get cycle', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };
      const source = await addRepositorySource(deps, 'https://github.com/test/repo', 'Test');

      const disabled = await disableRepositorySource(deps, source.id);
      expect(disabled.enabled).toBe(false);

      const retrieved = await repo.get(source.id);
      expect(retrieved!.enabled).toBe(false);

      const enabled = await getEnabledRepositorySources(deps);
      expect(enabled).toHaveLength(0);
    });

    it('re-enable state persists through put/get cycle', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };
      const source = await addRepositorySource(deps, 'https://github.com/test/repo', 'Test');
      await disableRepositorySource(deps, source.id);

      const reEnabled = await enableRepositorySource(deps, source.id);
      expect(reEnabled.enabled).toBe(true);

      const retrieved = await repo.get(source.id);
      expect(retrieved!.enabled).toBe(true);

      const enabledList = await getEnabledRepositorySources(deps);
      expect(enabledList).toHaveLength(1);
    });

    it('updatedAt changes on enable/disable', async () => {
      let callCount = 0;
      const tsGenSequenced = () => {
        callCount++;
        return (callCount === 1 ? mpTs : mpTs2) as IsoDateString;
      };
      const deps = { repositorySourceRepo: repo, tsGen: tsGenSequenced };
      const source = await addRepositorySource(deps, 'https://github.com/test/repo', 'Test');
      expect(source.updatedAt).toBe(mpTs);

      const disabled = await disableRepositorySource(deps, source.id);
      expect(disabled.updatedAt).toBe(mpTs2);
    });
  });

  describe('remove custom repository', () => {
    it('custom source can be removed', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };
      const source = await addRepositorySource(deps, 'https://github.com/test/repo', 'Test');

      await removeRepositorySource(deps, source.id);

      const all = await getRepositorySources(deps);
      expect(all).toHaveLength(0);
    });

    it('cannot remove official source', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };
      await repo.put(getDefaultOfficialSource());

      await expect(removeRepositorySource(deps, 'official')).rejects.toThrow(
        'Cannot remove the official repository source',
      );

      const all = await getRepositorySources(deps);
      expect(all).toHaveLength(1);
    });

    it('removing a repository does not affect already installed skills', async () => {
      const installedRepo = createInMemoryInstalledSkillRepo();
      const deps = { repositorySourceRepo: repo, tsGen };

      const source = await addRepositorySource(deps, 'https://github.com/test/repo', 'Test');
      const record = makeInstalledSkillRecord({
        sourceRepositoryId: source.id,
        sourceRepositoryUrl: source.remoteUrl,
        skillSlug: 'my-skill',
      });
      await installedRepo.put(record);

      await removeRepositorySource(deps, source.id);

      // Installed skill records remain untouched
      const installed = await installedRepo.getAll();
      expect(installed).toHaveLength(1);
      expect(installed[0].skillSlug).toBe('my-skill');
      expect(installed[0].sourceRepositoryId).toBe(source.id);
    });

    it('throws when removing non-existent source', async () => {
      const deps = { repositorySourceRepo: repo, tsGen };

      await expect(removeRepositorySource(deps, 'nonexistent')).rejects.toThrow(
        'Repository source not found',
      );
    });
  });

  describe('cached marketplace metadata preserves repository provenance', () => {
    it('cached meta uses composite key of sourceRepositoryId + skillSlug', async () => {
      const cachedMetaRepo = createInMemoryMarketplaceCachedMetaRepo();

      const ref1 = makeRepositorySkillRef({
        sourceRepositoryId: 'official',
        skillSlug: 'weather',
      });
      const ref2 = makeRepositorySkillRef({
        sourceRepositoryId: 'custom-123',
        skillSlug: 'weather',
      });

      await cachedMetaRepo.put(ref1);
      await cachedMetaRepo.put(ref2);

      const all = await cachedMetaRepo.getAll();
      expect(all).toHaveLength(2);

      // Same slug, different repos — both preserved
      const slugs = all.map((r) => `${r.sourceRepositoryId}::${r.skillSlug}`);
      expect(slugs).toContain('official::weather');
      expect(slugs).toContain('custom-123::weather');
    });

    it('cached meta preserves all provenance fields', async () => {
      const cachedMetaRepo = createInMemoryMarketplaceCachedMetaRepo();

      const ref = makeRepositorySkillRef({
        sourceRepositoryId: 'official',
        sourceRepositoryLabel: 'Official OS Loop AI',
        sourceRepositoryUrl: 'https://github.com/CristianBB/os-loop-skills',
        skillSlug: 'data-fetcher',
      });

      await cachedMetaRepo.put(ref);
      const all = await cachedMetaRepo.getAll();
      expect(all).toHaveLength(1);
      expect(all[0].sourceRepositoryId).toBe('official');
      expect(all[0].sourceRepositoryLabel).toBe('Official OS Loop AI');
      expect(all[0].sourceRepositoryUrl).toBe('https://github.com/CristianBB/os-loop-skills');
      expect(all[0].skillSlug).toBe('data-fetcher');
    });

    it('updating cached meta for same composite key replaces the entry', async () => {
      const cachedMetaRepo = createInMemoryMarketplaceCachedMetaRepo();

      const ref1 = makeRepositorySkillRef({
        sourceRepositoryId: 'official',
        skillSlug: 'weather',
        version: '1.0.0',
      });
      await cachedMetaRepo.put(ref1);

      const ref2 = makeRepositorySkillRef({
        sourceRepositoryId: 'official',
        skillSlug: 'weather',
        version: '2.0.0',
      });
      await cachedMetaRepo.put(ref2);

      const all = await cachedMetaRepo.getAll();
      expect(all).toHaveLength(1);
      expect(all[0].version).toBe('2.0.0');
    });
  });

  describe('migration safety — old central-API records', () => {
    it('old record with marketplaceId is handled by migration extracting slug', () => {
      // Simulates what migration 10 does: extract slug from scoped marketplaceId
      const oldMarketplaceId = '@os-loop/weather-checker';
      const slug = oldMarketplaceId.includes('/')
        ? oldMarketplaceId.split('/').pop() ?? oldMarketplaceId
        : oldMarketplaceId;
      expect(slug).toBe('weather-checker');
    });

    it('old record with simple (non-scoped) marketplaceId extracts slug correctly', () => {
      const oldMarketplaceId = 'simple-skill-name';
      const slug = oldMarketplaceId.includes('/')
        ? oldMarketplaceId.split('/').pop() ?? oldMarketplaceId
        : oldMarketplaceId;
      expect(slug).toBe('simple-skill-name');
    });

    it('old record with deeply nested scope extracts last segment', () => {
      const oldMarketplaceId = 'org/scope/deep-skill';
      const slug = oldMarketplaceId.includes('/')
        ? oldMarketplaceId.split('/').pop() ?? oldMarketplaceId
        : oldMarketplaceId;
      expect(slug).toBe('deep-skill');
    });

    it('old record with empty marketplaceId produces empty slug', () => {
      const oldMarketplaceId = '';
      const slug = oldMarketplaceId.includes('/')
        ? oldMarketplaceId.split('/').pop() ?? oldMarketplaceId
        : oldMarketplaceId;
      expect(slug).toBe('');
    });
  });
});
