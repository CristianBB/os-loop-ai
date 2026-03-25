import { describe, it, expect, beforeEach } from 'vitest';
import type { IsoDateString, MarketplaceRepositorySource } from '@/types';
import type { RepositorySourceKind } from '@/types/marketplace-repository';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';
import {
  OFFICIAL_REPOSITORY_URL,
  getRepositorySources,
  getEnabledRepositorySources,
  addRepositorySource,
  removeRepositorySource,
  enableRepositorySource,
  disableRepositorySource,
  getDefaultOfficialSource,
  type RepositorySourceManagerDeps,
} from '@/lib/marketplace/repository-source-manager';

const ts = '2025-07-01T12:00:00.000Z' as IsoDateString;

function createInMemoryRepositorySourceRepo(): RepositorySourceRepository {
  const store = new Map<string, MarketplaceRepositorySource>();

  return {
    async get(id: string) {
      return store.get(id);
    },
    async getAll() {
      return [...store.values()];
    },
    async put(entity: MarketplaceRepositorySource) {
      store.set(entity.id, entity);
      return entity.id;
    },
    async bulkPut(entities: MarketplaceRepositorySource[]) {
      return entities.map((e) => {
        store.set(e.id, e);
        return e.id;
      });
    },
    async delete(id: string) {
      store.delete(id);
    },
    async count() {
      return store.size;
    },
    async clear() {
      store.clear();
    },
    async getByUrl(url: string) {
      return [...store.values()].find((s) => s.remoteUrl === url);
    },
    async getEnabled() {
      return [...store.values()].filter((s) => s.enabled);
    },
    async getByKind(kind: RepositorySourceKind) {
      return [...store.values()].filter((s) => s.kind === kind);
    },
  };
}

function makeDeps(repo?: RepositorySourceRepository): RepositorySourceManagerDeps {
  return {
    repositorySourceRepo: repo ?? createInMemoryRepositorySourceRepo(),
    tsGen: () => ts,
  };
}

function makeOfficialSource(): MarketplaceRepositorySource {
  return {
    id: 'official',
    label: 'Official OS Loop AI',
    kind: 'official',
    remoteUrl: OFFICIAL_REPOSITORY_URL,
    enabled: true,
    priority: 0,
    trustMode: 'full',
    isOfficial: true,
    createdAt: ts,
    updatedAt: ts,
  };
}

function makeCustomSource(overrides: Partial<MarketplaceRepositorySource> = {}): MarketplaceRepositorySource {
  return {
    id: 'custom-1',
    label: 'User Skills',
    kind: 'custom',
    remoteUrl: 'https://github.com/user/skills',
    enabled: true,
    priority: 100,
    trustMode: 'manual_review',
    isOfficial: false,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('repository-source-manager', () => {
  let deps: RepositorySourceManagerDeps;
  let repo: RepositorySourceRepository;

  beforeEach(async () => {
    repo = createInMemoryRepositorySourceRepo();
    deps = makeDeps(repo);

    // Seed official source
    await repo.put(makeOfficialSource());
  });

  describe('getRepositorySources', () => {
    it('returns all sources including official', async () => {
      await repo.put(makeCustomSource());

      const sources = await getRepositorySources(deps);

      expect(sources).toHaveLength(2);
      const ids = sources.map((s) => s.id);
      expect(ids).toContain('official');
      expect(ids).toContain('custom-1');
    });

    it('returns only official when no custom sources exist', async () => {
      const sources = await getRepositorySources(deps);

      expect(sources).toHaveLength(1);
      expect(sources[0].id).toBe('official');
      expect(sources[0].isOfficial).toBe(true);
    });
  });

  describe('getEnabledRepositorySources', () => {
    it('returns only enabled sources', async () => {
      await repo.put(makeCustomSource({ id: 'custom-enabled', enabled: true }));
      await repo.put(makeCustomSource({
        id: 'custom-disabled',
        enabled: false,
        remoteUrl: 'https://github.com/user/disabled-skills',
      }));

      const enabled = await getEnabledRepositorySources(deps);

      expect(enabled).toHaveLength(2); // official + custom-enabled
      const ids = enabled.map((s) => s.id);
      expect(ids).toContain('official');
      expect(ids).toContain('custom-enabled');
      expect(ids).not.toContain('custom-disabled');
    });

    it('filters disabled sources', async () => {
      await repo.put(makeCustomSource({ enabled: false }));

      const enabled = await getEnabledRepositorySources(deps);

      expect(enabled).toHaveLength(1);
      expect(enabled[0].id).toBe('official');
    });
  });

  describe('addRepositorySource', () => {
    it('adds a new custom source with correct fields', async () => {
      const source = await addRepositorySource(
        deps,
        'https://github.com/org/skills',
        'Org Skills',
      );

      expect(source.label).toBe('Org Skills');
      expect(source.remoteUrl).toBe('https://github.com/org/skills');
      expect(source.kind).toBe('custom');
      expect(source.isOfficial).toBe(false);
      expect(source.enabled).toBe(true);
      expect(source.priority).toBe(100);
      expect(source.trustMode).toBe('manual_review');
      expect(source.id).toMatch(/^custom-/);
      expect(source.createdAt).toBe(ts);
      expect(source.updatedAt).toBe(ts);
    });

    it('persists the added source', async () => {
      const source = await addRepositorySource(
        deps,
        'https://github.com/org/skills',
        'Org Skills',
      );

      const sources = await getRepositorySources(deps);
      expect(sources).toHaveLength(2);
      expect(sources.map((s) => s.id)).toContain(source.id);
    });

    it('rejects duplicate source URLs', async () => {
      await addRepositorySource(deps, 'https://github.com/user/skills', 'User Skills');
      await expect(
        addRepositorySource(deps, 'https://github.com/user/skills', 'Same URL'),
      ).rejects.toThrow('already exists');
    });
  });

  describe('removeRepositorySource', () => {
    it('removes a custom source by id', async () => {
      await repo.put(makeCustomSource());
      await removeRepositorySource(deps, 'custom-1');

      const sources = await getRepositorySources(deps);
      expect(sources).toHaveLength(1);
      expect(sources[0].id).toBe('official');
    });

    it('protects the official source from removal', async () => {
      await expect(removeRepositorySource(deps, 'official')).rejects.toThrow(
        'Cannot remove the official repository source',
      );
    });

    it('throws when source not found', async () => {
      await expect(
        removeRepositorySource(deps, 'nonexistent-id'),
      ).rejects.toThrow('Repository source not found: nonexistent-id');
    });
  });

  describe('enableRepositorySource', () => {
    it('enables a disabled source by id', async () => {
      await repo.put(makeCustomSource({ enabled: false }));

      const source = await enableRepositorySource(deps, 'custom-1');

      expect(source.enabled).toBe(true);
      expect(source.updatedAt).toBe(ts);
    });

    it('persists the enabled state', async () => {
      await repo.put(makeCustomSource({ enabled: false }));
      await enableRepositorySource(deps, 'custom-1');

      const fetched = await repo.get('custom-1');
      expect(fetched!.enabled).toBe(true);
    });

    it('throws when source not found', async () => {
      await expect(enableRepositorySource(deps, 'nonexistent-id')).rejects.toThrow(
        'Repository source not found: nonexistent-id',
      );
    });
  });

  describe('disableRepositorySource', () => {
    it('disables an enabled source by id', async () => {
      await repo.put(makeCustomSource({ enabled: true }));

      const source = await disableRepositorySource(deps, 'custom-1');

      expect(source.enabled).toBe(false);
      expect(source.updatedAt).toBe(ts);
    });

    it('persists the disabled state', async () => {
      await repo.put(makeCustomSource({ enabled: true }));
      await disableRepositorySource(deps, 'custom-1');

      const fetched = await repo.get('custom-1');
      expect(fetched!.enabled).toBe(false);
    });

    it('throws when source not found', async () => {
      await expect(
        disableRepositorySource(deps, 'nonexistent-id'),
      ).rejects.toThrow('Repository source not found: nonexistent-id');
    });
  });

  describe('getDefaultOfficialSource', () => {
    it('returns correct shape', () => {
      const source = getDefaultOfficialSource();

      expect(source.id).toBe('official');
      expect(source.label).toBe('Official OS Loop AI');
      expect(source.kind).toBe('official');
      expect(source.remoteUrl).toBe(OFFICIAL_REPOSITORY_URL);
      expect(source.enabled).toBe(true);
      expect(source.priority).toBe(0);
      expect(source.trustMode).toBe('full');
      expect(source.isOfficial).toBe(true);
      expect(source.createdAt).toBeDefined();
      expect(source.updatedAt).toBeDefined();
    });

    it('has valid ISO date strings', () => {
      const source = getDefaultOfficialSource();
      expect(new Date(source.createdAt).toISOString()).toBe(source.createdAt);
      expect(new Date(source.updatedAt).toISOString()).toBe(source.updatedAt);
    });
  });
});
