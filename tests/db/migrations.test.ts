import { describe, it, expect, vi } from 'vitest';
import { MIGRATIONS } from '@/lib/db/migrations';

describe('MIGRATIONS', () => {
  it('exports a migrations record', () => {
    expect(MIGRATIONS).toBeDefined();
    expect(typeof MIGRATIONS).toBe('object');
  });

  it('has no migration for version 1 (initial schema)', () => {
    expect(MIGRATIONS[1]).toBeUndefined();
  });

  it('has a migration for version 2 (conversation schema update)', () => {
    expect(MIGRATIONS[2]).toBeDefined();
    expect(typeof MIGRATIONS[2]).toBe('function');
  });

  it('has a migration for version 9 (repository sources seeding)', () => {
    expect(MIGRATIONS[9]).toBeDefined();
    expect(typeof MIGRATIONS[9]).toBe('function');
  });

  it('has a migration for version 10 (full repository model transformation)', () => {
    expect(MIGRATIONS[10]).toBeDefined();
    expect(typeof MIGRATIONS[10]).toBe('function');
  });

  describe('migration 9 — repository source seeding', () => {
    function makeMockTx(tables: Record<string, Record<string, unknown>[]>) {
      const stores = { ...tables };
      return {
        table(name: string) {
          if (!stores[name]) stores[name] = [];
          const data = stores[name];
          return {
            get(key: string) {
              return Promise.resolve(
                data.find((r) => Object.values(r).includes(key)),
              );
            },
            add(record: Record<string, unknown>) {
              data.push(record);
              return Promise.resolve();
            },
            toCollection() {
              return {
                modify(fn: (item: Record<string, unknown>) => void) {
                  data.forEach((item) => fn(item));
                  return Promise.resolve(data.length);
                },
              };
            },
          };
        },
      };
    }

    it('seeds official repository source when table is empty', async () => {
      const tables: Record<string, Record<string, unknown>[]> = {
        repositorySources: [],
        installedSkillRecords: [],
        skillPackages: [],
      };
      const tx = makeMockTx(tables);

      await MIGRATIONS[9](tx as never);

      expect(tables.repositorySources).toHaveLength(1);
      const seeded = tables.repositorySources[0] as Record<string, unknown>;
      expect(seeded.url).toBe('https://github.com/os-loop-ai/marketplace');
      expect(seeded.official).toBe(true);
      expect(seeded.enabled).toBe(true);
    });

    it('does not duplicate official source if already present', async () => {
      const existing = {
        url: 'https://github.com/os-loop-ai/marketplace',
        name: 'Official',
        enabled: true,
        official: true,
        addedAt: '2025-01-01T00:00:00.000Z',
      };
      const tables: Record<string, Record<string, unknown>[]> = {
        repositorySources: [existing],
        installedSkillRecords: [],
        skillPackages: [],
      };
      const tx = makeMockTx(tables);

      await MIGRATIONS[9](tx as never);

      expect(tables.repositorySources).toHaveLength(1);
    });

    it('adds sourceRepositoryUrl key to installed skill records missing it', async () => {
      const record: Record<string, unknown> = { skillId: 'sk-1', marketplaceId: 'test-skill' };
      const tables: Record<string, Record<string, unknown>[]> = {
        repositorySources: [],
        installedSkillRecords: [record],
        skillPackages: [],
      };
      const tx = makeMockTx(tables);

      await MIGRATIONS[9](tx as never);

      // Migration adds the key with value undefined (field exists but no URL assigned yet)
      expect('sourceRepositoryUrl' in record).toBe(true);
    });

    it('adds sourceRepositoryUrl to skill packages missing it', async () => {
      const pkg: Record<string, unknown> = { id: 'pkg-1', name: 'test' };
      const tables: Record<string, Record<string, unknown>[]> = {
        repositorySources: [],
        installedSkillRecords: [],
        skillPackages: [pkg],
      };
      const tx = makeMockTx(tables);

      await MIGRATIONS[9](tx as never);

      expect((pkg as Record<string, unknown>).sourceRepositoryUrl).toBeNull();
    });
  });

  describe('migration 10 — full repository model transformation', () => {
    function makeMockTx10(tables: Record<string, Record<string, unknown>[]>) {
      const stores: Record<string, Record<string, unknown>[]> = {};
      for (const [k, v] of Object.entries(tables)) {
        stores[k] = [...v];
      }
      return {
        table(name: string) {
          if (!stores[name]) stores[name] = [];
          const data = stores[name];
          return {
            get(key: string) {
              return Promise.resolve(
                data.find((r) => r.id === key),
              );
            },
            add(record: Record<string, unknown>) {
              data.push(record);
              return Promise.resolve();
            },
            clear() {
              data.length = 0;
              return Promise.resolve();
            },
            toArray() {
              return Promise.resolve([...data]);
            },
            toCollection() {
              return {
                modify(fn: (item: Record<string, unknown>) => void) {
                  data.forEach((item) => fn(item));
                  return Promise.resolve(data.length);
                },
              };
            },
          };
        },
        _stores: stores,
      };
    }

    it('transforms repository source fields: url→remoteUrl, name→label, official→isOfficial', async () => {
      const oldSource = {
        url: 'https://github.com/os-loop-ai/marketplace',
        name: 'Official OS Loop AI',
        enabled: true,
        official: true,
        addedAt: '2025-01-01T00:00:00.000Z',
      };
      const tx = makeMockTx10({
        repositorySources: [oldSource],
        installedSkillRecords: [],
        skillPackages: [],
      });

      await MIGRATIONS[10](tx as never);

      const sources = tx._stores.repositorySources;
      expect(sources).toHaveLength(1);
      const migrated = sources[0] as Record<string, unknown>;
      expect(migrated.remoteUrl).toBe('https://github.com/os-loop-ai/marketplace');
      expect(migrated.label).toBe('Official OS Loop AI');
      expect(migrated.isOfficial).toBe(true);
      expect(migrated.kind).toBe('official');
      expect(migrated.id).toBe('official');
      expect(migrated.priority).toBe(0);
      expect(migrated.trustMode).toBe('full');
    });

    it('transforms custom repository source with correct kind and priority', async () => {
      const customSource = {
        url: 'https://github.com/custom/repo',
        name: 'Custom Repo',
        enabled: true,
        official: false,
        addedAt: '2025-02-01T00:00:00.000Z',
      };
      const tx = makeMockTx10({
        repositorySources: [customSource],
        installedSkillRecords: [],
        skillPackages: [],
      });

      await MIGRATIONS[10](tx as never);

      const sources = tx._stores.repositorySources;
      // custom + official (re-seeded)
      const custom = sources.find((s) => !s.isOfficial)!;
      expect(custom).toBeDefined();
      expect(custom.kind).toBe('custom');
      expect(custom.priority).toBe(100);
      expect(custom.trustMode).toBe('manual_review');
      expect(custom.isOfficial).toBe(false);
      expect(custom.remoteUrl).toBe('https://github.com/custom/repo');
    });

    it('ensures official source exists even if not in old data', async () => {
      const tx = makeMockTx10({
        repositorySources: [],
        installedSkillRecords: [],
        skillPackages: [],
      });

      await MIGRATIONS[10](tx as never);

      const sources = tx._stores.repositorySources;
      expect(sources).toHaveLength(1);
      const official = sources[0] as Record<string, unknown>;
      expect(official.id).toBe('official');
      expect(official.isOfficial).toBe(true);
      expect(official.remoteUrl).toBe('https://github.com/os-loop-ai/marketplace');
    });

    it('migrates marketplaceId to skillSlug on installed records', async () => {
      const officialSource = {
        url: 'https://github.com/os-loop-ai/marketplace',
        name: 'Official',
        enabled: true,
        official: true,
        addedAt: '2025-01-01T00:00:00.000Z',
      };
      const record = {
        skillId: 'sk-1',
        marketplaceId: '@os-loop/weather-checker',
        sourceRepositoryUrl: 'https://github.com/os-loop-ai/marketplace',
      };
      const tx = makeMockTx10({
        repositorySources: [officialSource],
        installedSkillRecords: [record],
        skillPackages: [],
      });

      await MIGRATIONS[10](tx as never);

      const r = record as Record<string, unknown>;
      expect(r.skillSlug).toBe('weather-checker');
      expect(r.sourceRepositoryId).toBe('official');
      expect(r.marketplaceId).toBeUndefined();
    });

    it('migrates simple marketplaceId (non-scoped) to skillSlug', async () => {
      const record = {
        skillId: 'sk-2',
        marketplaceId: 'simple-skill',
        sourceRepositoryUrl: undefined,
      };
      const tx = makeMockTx10({
        repositorySources: [],
        installedSkillRecords: [record],
        skillPackages: [],
      });

      await MIGRATIONS[10](tx as never);

      const r = record as Record<string, unknown>;
      expect(r.skillSlug).toBe('simple-skill');
      expect(r.sourceRepositoryId).toBe('official');
    });

    it('cleans trustMetadata on skill packages — removes installCount, rating, ratingCount', async () => {
      const pkg = {
        id: 'pkg-1',
        trustMetadata: {
          installCount: 500,
          rating: 4.5,
          ratingCount: 20,
          official: true,
          securityStatus: 'audited',
        },
        marketplaceId: 'old-marketplace-id',
      };
      const tx = makeMockTx10({
        repositorySources: [],
        installedSkillRecords: [],
        skillPackages: [pkg],
      });

      await MIGRATIONS[10](tx as never);

      const p = pkg as Record<string, unknown>;
      const meta = p.trustMetadata as Record<string, unknown>;
      expect(meta.installCount).toBeUndefined();
      expect(meta.rating).toBeUndefined();
      expect(meta.ratingCount).toBeUndefined();
      expect(meta.isOfficial).toBe(true);
      expect(meta.official).toBeUndefined();
      expect(meta.repositoryStars).toBeNull();
      expect(meta.lastCommitAt).toBeNull();
      expect(p.marketplaceId).toBeUndefined();
    });

    it('sets isOfficial to false on trustMetadata when neither official nor isOfficial existed', async () => {
      const pkg = {
        id: 'pkg-2',
        trustMetadata: {
          securityStatus: 'unaudited',
        },
      };
      const tx = makeMockTx10({
        repositorySources: [],
        installedSkillRecords: [],
        skillPackages: [pkg],
      });

      await MIGRATIONS[10](tx as never);

      const meta = (pkg as Record<string, unknown>).trustMetadata as Record<string, unknown>;
      expect(meta.isOfficial).toBe(false);
    });
  });

  it('has a migration for version 11 (skill draft forkedFrom backfill)', () => {
    expect(MIGRATIONS[11]).toBeDefined();
    expect(typeof MIGRATIONS[11]).toBe('function');
  });

  describe('migration 11 — skill draft forkedFrom backfill', () => {
    function makeMockTx11(drafts: Record<string, unknown>[]) {
      return {
        table(name: string) {
          if (name === 'skillDrafts') {
            return {
              toCollection() {
                return {
                  modify(fn: (d: Record<string, unknown>) => void) {
                    for (const d of drafts) fn(d);
                    return Promise.resolve(drafts.length);
                  },
                };
              },
            };
          }
          throw new Error(`Unexpected table: ${name}`);
        },
      };
    }

    it('adds forkedFrom: null to existing drafts without the field', async () => {
      const draft: Record<string, unknown> = {
        id: 'draft-1',
        name: 'old-draft',
        sourceType: 'local',
      };
      const tx = makeMockTx11([draft]);

      await MIGRATIONS[11](tx as never);

      expect(draft.forkedFrom).toBeNull();
    });

    it('does not overwrite existing forkedFrom value', async () => {
      const origin = {
        sourceRepositoryId: 'some-repo',
        sourceRepositoryUrl: 'https://github.com/org/repo',
        skillSlug: 'skill-x',
        originalVersion: '1.0.0',
      };
      const draft: Record<string, unknown> = {
        id: 'draft-2',
        name: 'forked-draft',
        forkedFrom: origin,
      };
      const tx = makeMockTx11([draft]);

      await MIGRATIONS[11](tx as never);

      expect(draft.forkedFrom).toEqual(origin);
    });
  });
});
