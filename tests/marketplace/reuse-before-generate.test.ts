import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, MarketplaceRepositorySource } from '@/types';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { buildFromLegacyPackage } from '../skills/skill-test-helpers';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createMarketplaceHandler } from '@/lib/marketplace/marketplace-handler';
import type { MarketplaceServiceDeps } from '@/lib/marketplace/marketplace-service';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import { makeSkillPackage, makeSkillManifest } from '../skills/skill-test-helpers';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';
import type { RepositorySkillEntry, RepositorySkillArtifacts, RepositoryMetadata, RepositorySourceKind } from '@/types/marketplace-repository';
import {
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemorySkillPackageRepo,
  resetMarketplaceIdCounter,
  mpTs,
} from './marketplace-test-helpers';
import {
  createInMemoryDefinitionRepo,
  createInMemoryVersionRepo,
  createInMemoryInstanceRepo,
} from '../skills/skill-store-test-helpers';

let idCounter = 0;
const mockIdGen = (): UUIDv7 =>
  `01942e8f-d000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-07-25T12:00:00.000Z' as IsoDateString;

function createInMemoryRepositorySourceRepo(
  initial: MarketplaceRepositorySource[] = [],
): RepositorySourceRepository {
  const store = new Map<string, MarketplaceRepositorySource>();
  for (const s of initial) store.set(s.id, s);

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

function makeRepositorySource(
  overrides: Partial<MarketplaceRepositorySource> = {},
): MarketplaceRepositorySource {
  return {
    id: 'repo-source-001',
    label: 'Test Repository',
    kind: 'official',
    remoteUrl: 'https://github.com/test-org/skills-repo',
    enabled: true,
    priority: 1,
    trustMode: 'full',
    isOfficial: true,
    createdAt: mpTs,
    updatedAt: mpTs,
    ...overrides,
  };
}

function createStubRepositoryAdapter(
  config: {
    listSkillsResult?: RepositorySkillEntry[];
    fetchArtifactsResult?: RepositorySkillArtifacts;
    metadataResult?: RepositoryMetadata;
    listSkillsError?: Error;
  } = {},
): MarketplaceRepositoryAdapter {
  return {
    async listSkills(_repoUrl: string): Promise<RepositorySkillEntry[]> {
      if (config.listSkillsError) throw config.listSkillsError;
      return config.listSkillsResult ?? [];
    },
    async getSkillManifest() {
      throw new Error('Not configured');
    },
    async getSkillExecution() {
      throw new Error('Not configured');
    },
    async getSkillDocs() {
      return null;
    },
    async fetchSkillArtifacts(
      _repoUrl: string,
      _skillSlug: string,
      _version: string,
    ): Promise<RepositorySkillArtifacts> {
      if (!config.fetchArtifactsResult) throw new Error('No artifacts configured');
      return config.fetchArtifactsResult;
    },
    async getRepositoryMetadata(_repoUrl: string): Promise<RepositoryMetadata> {
      return config.metadataResult ?? { stars: 42, lastCommitAt: mpTs };
    },
    async getSkillVersion(): Promise<string> {
      return config.fetchArtifactsResult?.version ?? '1.0.0';
    },
  };
}

beforeEach(() => {
  idCounter = 0;
  resetMarketplaceIdCounter();
});

describe('reuse-before-generate resolution policy', () => {
  it('uses installed skill when capability matches (no marketplace call needed)', () => {
    const skillRegistry = createSkillRegistry();

    const pkg = makeSkillPackage({
      name: 'local-weather',
      lifecycleState: 'installed',
      manifest: makeSkillManifest({ capabilities: ['weather-lookup'] }),
    });
    const { definition, version, instance } = buildFromLegacyPackage(pkg);
    skillRegistry.register(definition, version, instance);

    const matches = skillRegistry.resolveByCapability('weather-lookup');
    expect(matches).toHaveLength(1);
    expect(matches[0].definition.slug).toBe('local-weather');
  });

  it('searches repositories when no installed skill matches', async () => {
    const skillRegistry = createSkillRegistry();

    const matches = skillRegistry.resolveByCapability('translation');
    expect(matches).toHaveLength(0);

    const source = makeRepositorySource({ id: 'repo-reuse-001' });

    const deps: MarketplaceServiceDeps = {
      repositoryAdapter: createStubRepositoryAdapter({
        listSkillsResult: [
          {
            name: 'translate-skill',
            description: 'Translation capability',
            version: '1.0.0',
            author: 'test-author',
            folderPath: 'skills/translate-skill',
            tags: ['translation'],
          },
        ],
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),

      skillRegistry,
      toolRegistry: createToolRegistry(),
      definitionRepo: createInMemoryDefinitionRepo(),
      versionRepo: createInMemoryVersionRepo(),
      instanceRepo: createInMemoryInstanceRepo(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
    const result = await handler.handleMarketplaceSearch('translation', null);

    expect(result.resultCount).toBe(1);
    expect(result.results[0].skillSlug).toBe('translate-skill');
    expect(result.results[0].title).toBe('translate-skill');
    expect(result.sourcesSummary).toBeDefined();
    expect(result.sourcesSummary[0].status).toBe('success');
  });

  it('generates local skill only when repositories return no results', async () => {
    const skillRegistry = createSkillRegistry();

    const matches = skillRegistry.resolveByCapability('quantum-compute');
    expect(matches).toHaveLength(0);

    const source = makeRepositorySource({ id: 'repo-reuse-002' });

    const deps: MarketplaceServiceDeps = {
      repositoryAdapter: createStubRepositoryAdapter({
        listSkillsResult: [],
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),

      skillRegistry,
      toolRegistry: createToolRegistry(),
      definitionRepo: createInMemoryDefinitionRepo(),
      versionRepo: createInMemoryVersionRepo(),
      instanceRepo: createInMemoryInstanceRepo(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
    const searchResult = await handler.handleMarketplaceSearch('quantum-compute', null);

    expect(searchResult.resultCount).toBe(0);
    expect(searchResult.sourcesSummary).toBeDefined();
    // At this point the runtime would issue skill_generate_local since no repository results
  });

  it('repository unavailability does not block generation fallback', async () => {
    const skillRegistry = createSkillRegistry();
    const source = makeRepositorySource({ id: 'repo-reuse-003' });

    const deps: MarketplaceServiceDeps = {
      repositoryAdapter: createStubRepositoryAdapter({
        listSkillsError: new Error('Repository unreachable'),
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),

      skillRegistry,
      toolRegistry: createToolRegistry(),
      definitionRepo: createInMemoryDefinitionRepo(),
      versionRepo: createInMemoryVersionRepo(),
      instanceRepo: createInMemoryInstanceRepo(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
    const searchResult = await handler.handleMarketplaceSearch('anything', null);

    // Graceful degradation: returns empty, allowing runtime to fall through to generate
    expect(searchResult.resultCount).toBe(0);
    expect(searchResult.results).toHaveLength(0);
    expect(searchResult.sourcesSummary).toBeDefined();
    expect(searchResult.sourcesSummary[0].status).toBe('error');
  });

  it('installs repository skill and it becomes available in registry', async () => {
    const skillRegistry = createSkillRegistry();
    const source = makeRepositorySource({ id: 'repo-reuse-004' });
    const artifacts: RepositorySkillArtifacts = {
      manifest: makeSkillManifest(),
      moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
      uiModuleSource: null,
      docs: null,
      configSchema: null,
      version: '1.0.0',
      author: 'test-author',
      name: 'installed-via-repository',
      description: 'A repository skill',
    };

    const deps: MarketplaceServiceDeps = {
      repositoryAdapter: createStubRepositoryAdapter({
        fetchArtifactsResult: artifacts,
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),

      skillRegistry,
      toolRegistry: createToolRegistry(),
      definitionRepo: createInMemoryDefinitionRepo(),
      versionRepo: createInMemoryVersionRepo(),
      instanceRepo: createInMemoryInstanceRepo(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
    const installResult = await handler.handleSkillInstall('repo-reuse-004', 'installed-via-repository');

    // After install, skill is in the registry and can be reused
    const resolved = skillRegistry.resolve(installResult.skillId);
    expect(resolved).toBeDefined();
    expect(resolved!.definition.slug).toBe('installed-via-repository');
    expect(resolved!.definition.sourceType).toBe('marketplace');
  });
});
