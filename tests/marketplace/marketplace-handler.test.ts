import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, MarketplaceRepositorySource } from '@/types';
import { createMarketplaceHandler } from '@/lib/marketplace/marketplace-handler';
import type { MarketplaceServiceDeps } from '@/lib/marketplace/marketplace-service';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';
import type { RepositorySkillEntry, RepositorySkillArtifacts, RepositoryMetadata, RepositorySourceKind } from '@/types/marketplace-repository';
import { makeSkillManifest } from '../skills/skill-test-helpers';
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
  `01942e8f-c000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-07-20T12:00:00.000Z' as IsoDateString;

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

function createDeps(
  overrides: Partial<MarketplaceServiceDeps> = {},
): MarketplaceServiceDeps {
  return {
    repositoryAdapter: createNoopRepositoryAdapter(),
    repositorySourceRepo: createInMemoryRepositorySourceRepo(),
    installedSkillRepo: createInMemoryInstalledSkillRepo(),
    updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
    cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
    packageRepo: createInMemorySkillPackageRepo(),
    skillRegistry: createSkillRegistry(),
    toolRegistry: createToolRegistry(),
    definitionRepo: createInMemoryDefinitionRepo(),
    versionRepo: createInMemoryVersionRepo(),
    instanceRepo: createInMemoryInstanceRepo(),
    idGen: mockIdGen,
    tsGen: mockTsGen,
    ...overrides,
  };
}

beforeEach(() => {
  idCounter = 0;
  resetMarketplaceIdCounter();
});

describe('marketplace handler', () => {
  describe('handleMarketplaceSearch', () => {
    it('calls searchRepositories and returns MarketplaceSearchResultEntry', async () => {
      const source = makeRepositorySource({ id: 'repo-handler-001' });
      const deps = createDeps({
        repositoryAdapter: createStubRepositoryAdapter({
          listSkillsResult: [
            {
              name: 'email-skill',
              description: 'Email sending capability',
              version: '1.0.0',
              author: 'test-author',
              folderPath: 'skills/email-skill',
              tags: ['email'],
            },
          ],
        }),
        repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      });

      const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });

      const result = await handler.handleMarketplaceSearch('email', null);

      expect(result.type).toBe('marketplace_search');
      expect(result.resultCount).toBe(1);
      expect(result.results).toHaveLength(1);
      expect(result.results[0].skillSlug).toBe('email-skill');
      expect(result.results[0].title).toBe('email-skill');
      expect(result.sourcesSummary).toBeDefined();
      expect(result.sourcesSummary.length).toBeGreaterThanOrEqual(1);
    });

    it('maps results to { sourceRepositoryId, skillSlug, title, shortDescription, sourceRepositoryUrl } format', async () => {
      const source = makeRepositorySource({
        id: 'repo-handler-002',
        remoteUrl: 'https://github.com/test-org/calc-repo',
      });
      const deps = createDeps({
        repositoryAdapter: createStubRepositoryAdapter({
          listSkillsResult: [
            {
              name: 'calc-skill',
              description: 'Calculator skill',
              version: '1.0.0',
              author: 'test-author',
              folderPath: 'skills/calc-skill',
              tags: [],
            },
          ],
        }),
        repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      });

      const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
      const result = await handler.handleMarketplaceSearch('calc', null);

      expect(result.results[0]).toEqual({
        sourceRepositoryId: 'repo-handler-002',
        skillSlug: 'calc-skill',
        title: 'calc-skill',
        shortDescription: 'Calculator skill',
        sourceRepositoryUrl: 'https://github.com/test-org/calc-repo',
      });
    });

    it('returns empty results when no repositories have matching skills', async () => {
      const source = makeRepositorySource({ id: 'repo-handler-003' });
      const deps = createDeps({
        repositoryAdapter: createStubRepositoryAdapter({
          listSkillsResult: [],
        }),
        repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      });

      const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
      const result = await handler.handleMarketplaceSearch('nonexistent', null);

      expect(result.resultCount).toBe(0);
      expect(result.results).toHaveLength(0);
    });

    it('returns empty results on repository error', async () => {
      const deps = createDeps({
        repositoryAdapter: createStubRepositoryAdapter({
          listSkillsError: new Error('Service down'),
        }),
        repositorySourceRepo: createInMemoryRepositorySourceRepo([
          makeRepositorySource({ id: 'repo-handler-004' }),
        ]),
      });

      const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
      const result = await handler.handleMarketplaceSearch('anything', null);

      expect(result.resultCount).toBe(0);
      expect(result.results).toHaveLength(0);
    });
  });

  describe('handleSkillInstall', () => {
    it('calls installFromRepository with sourceRepositoryId and skillSlug and returns SkillInstallResult', async () => {
      const source = makeRepositorySource({ id: 'repo-handler-install-001' });
      const artifacts: RepositorySkillArtifacts = {
        manifest: makeSkillManifest(),
        moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
        uiModuleSource: null,
        docs: null,
        configSchema: null,
        version: '1.0.0',
        author: 'test-author',
        name: 'installed-skill',
        description: 'A test skill',
      };

      const deps = createDeps({
        repositoryAdapter: createStubRepositoryAdapter({
          fetchArtifactsResult: artifacts,
        }),
        repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      });

      const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });

      const result = await handler.handleSkillInstall('repo-handler-install-001', 'installed-skill');

      expect(result.type).toBe('skill_install');
      expect(result.version).toBe('1.0.0');
      expect(result.skillId).toBeDefined();
      expect(result.sourceRepositoryId).toBe('repo-handler-install-001');
      expect(result.sourceRepositoryUrl).toBe(source.remoteUrl);
      expect(result.slug).toBe('installed-skill');
      expect(result.name).toBe('installed-skill');
      expect(result.hasViews).toBe(false);
      expect(result.workspaceSupport).toBe('none');
      expect(result.executionMode).toBe('declarative');
    });

    it('returns hasViews true and workspaceSupport when skill has views and uiModuleSource', async () => {
      const source = makeRepositorySource({ id: 'repo-handler-install-views-001' });
      const artifacts: RepositorySkillArtifacts = {
        manifest: makeSkillManifest({
          views: [{ viewId: 'workspace-list', entryComponent: 'WorkspaceList' }],
          workspaceSupport: 'required',
          executionMode: 'agentic',
        }),
        moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
        uiModuleSource: 'export function WorkspaceList() { return null; }',
        docs: null,
        configSchema: null,
        version: '2.0.0',
        author: 'test-author',
        name: 'studio-skill',
        description: 'A skill with views',
      };

      const deps = createDeps({
        repositoryAdapter: createStubRepositoryAdapter({
          fetchArtifactsResult: artifacts,
        }),
        repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      });

      const handler = createMarketplaceHandler({ marketplaceServiceDeps: deps });
      const result = await handler.handleSkillInstall('repo-handler-install-views-001', 'studio-skill');

      expect(result.hasViews).toBe(true);
      expect(result.workspaceSupport).toBe('required');
      expect(result.executionMode).toBe('agentic');
      expect(result.slug).toBe('studio-skill');
      expect(result.name).toBe('studio-skill');
    });
  });
});
