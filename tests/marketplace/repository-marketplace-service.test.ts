import { describe, it, expect, beforeEach } from 'vitest';
import type { IsoDateString, UUIDv7, MarketplaceRepositorySource } from '@/types';
import type { RepositorySourceKind, RepositorySkillEntry, RepositorySkillArtifacts, RepositoryMetadata } from '@/types/marketplace-repository';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import type { MarketplaceServiceDeps } from '@/lib/marketplace/marketplace-service';
import {
  searchRepositories,
  installFromRepository,
  exportAsRepositoryArtifact,
  checkForRepositoryUpdates,
  createRepositoryInstallPlan,
  updateFromRepository,
  preparePublicationPayload,
  computeSearchRelevance,
} from '@/lib/marketplace/marketplace-service';
import { makeSkillManifest } from '../skills/skill-test-helpers';
import {
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemorySkillPackageRepo,
  createInMemorySkillDraftRepo,
} from './marketplace-test-helpers';

const ts = '2025-07-01T12:00:00.000Z' as IsoDateString;
let idCounter = 0;

function makeId(): UUIDv7 {
  return `01942e8f-b000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

function createInMemoryRepositorySourceRepo(): RepositorySourceRepository {
  const store = new Map<string, MarketplaceRepositorySource>();
  return {
    async get(id: string) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(entity: MarketplaceRepositorySource) { store.set(entity.id, entity); return entity.id; },
    async bulkPut(entities: MarketplaceRepositorySource[]) { return entities.map((e) => { store.set(e.id, e); return e.id; }); },
    async delete(id: string) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByUrl(url: string) { return [...store.values()].find((s) => s.remoteUrl === url); },
    async getEnabled() { return [...store.values()].filter((s) => s.enabled); },
    async getByKind(kind: RepositorySourceKind) { return [...store.values()].filter((s) => s.kind === kind); },
  };
}

const REPO_URL_A = 'https://github.com/os-loop-ai/marketplace';
const REPO_URL_B = 'https://github.com/user/custom-skills';

const SOURCE_A: MarketplaceRepositorySource = {
  id: 'official',
  label: 'Official',
  kind: 'official',
  remoteUrl: REPO_URL_A,
  enabled: true,
  priority: 0,
  trustMode: 'full',
  isOfficial: true,
  createdAt: ts,
  updatedAt: ts,
};

const SOURCE_B: MarketplaceRepositorySource = {
  id: 'custom-1',
  label: 'Custom',
  kind: 'custom',
  remoteUrl: REPO_URL_B,
  enabled: true,
  priority: 100,
  trustMode: 'manual_review',
  isOfficial: false,
  createdAt: ts,
  updatedAt: ts,
};

function makeTestArtifacts(overrides: Partial<RepositorySkillArtifacts> = {}): RepositorySkillArtifacts {
  return {
    manifest: makeSkillManifest(),
    moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
    docs: '# Example Skill',
    configSchema: null,
    version: '1.0.0',
    author: 'test-author',
    name: 'example-skill',
    description: 'An example skill',
    ...overrides,
  };
}

function createStubRepositoryAdapter(config: {
  skills?: Record<string, RepositorySkillEntry[]>;
  artifacts?: Record<string, RepositorySkillArtifacts>;
  metadata?: RepositoryMetadata;
  errors?: Record<string, Error>;
} = {}): MarketplaceRepositoryAdapter {
  return {
    async listSkills(repoUrl: string): Promise<RepositorySkillEntry[]> {
      if (config.errors?.[repoUrl]) throw config.errors[repoUrl];
      return config.skills?.[repoUrl] ?? [];
    },
    async getSkillManifest(_repoUrl: string, _skillSlug: string) {
      return makeSkillManifest();
    },
    async getSkillExecution(_repoUrl: string, _skillSlug: string): Promise<string> {
      return 'export async function execute(args, host) { return { result: "done" }; }';
    },
    async getSkillDocs(_repoUrl: string, _skillSlug: string) {
      return '# Docs';
    },
    async fetchSkillArtifacts(repoUrl: string, skillSlug: string): Promise<RepositorySkillArtifacts> {
      const key = `${repoUrl}/${skillSlug}`;
      if (config.artifacts?.[key]) return config.artifacts[key];
      return makeTestArtifacts({ name: skillSlug });
    },
    async getRepositoryMetadata(_repoUrl: string): Promise<RepositoryMetadata> {
      return config.metadata ?? { stars: 42, lastCommitAt: ts };
    },
  };
}

function createStubToolRegistry() {
  return {
    register: () => {},
    unregister: () => {},
    get: () => undefined,
    getAll: () => [],
    has: () => false,
    resolve: () => [],
    count: () => 0,
  };
}

function createStubSkillRegistry() {
  return {
    register: () => {},
    unregister: () => {},
    get: () => undefined,
    getAll: () => [],
    resolve: () => [],
    count: () => 0,
    has: () => false,
  };
}

const defaultSkillsA: RepositorySkillEntry[] = [
  { name: 'web-search', description: 'Search the web', version: '2.0.0', author: 'official', folderPath: 'skills/web-search', tags: ['search', 'web'] },
  { name: 'summarize', description: 'Summarize text', version: '1.0.0', author: 'official', folderPath: 'skills/summarize', tags: ['text'] },
];

const defaultSkillsB: RepositorySkillEntry[] = [
  { name: 'translate', description: 'Translate text between languages', version: '1.0.0', author: 'user', folderPath: 'skills/translate', tags: ['translation', 'text'] },
];

describe('repository-based marketplace service', () => {
  let deps: MarketplaceServiceDeps;
  let repoSourceRepo: RepositorySourceRepository;
  let repositoryAdapter: MarketplaceRepositoryAdapter;

  beforeEach(async () => {
    idCounter = 0;
    repoSourceRepo = createInMemoryRepositorySourceRepo();

    await repoSourceRepo.put({ ...SOURCE_A });
    await repoSourceRepo.put({ ...SOURCE_B });

    repositoryAdapter = createStubRepositoryAdapter({
      skills: {
        [REPO_URL_A]: defaultSkillsA,
        [REPO_URL_B]: defaultSkillsB,
      },
    });

    deps = {
      repositoryAdapter,
      repositorySourceRepo: repoSourceRepo,
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),
      draftRepo: createInMemorySkillDraftRepo(),
      skillRegistry: createStubSkillRegistry() as never,
      toolRegistry: createStubToolRegistry() as never,
      idGen: makeId,
      tsGen: () => ts,
    };
  });

  describe('searchRepositories', () => {
    it('aggregates results from all enabled repositories', async () => {
      const result = await searchRepositories(deps, 'text', 1, 20);

      expect(result.results).toHaveLength(2);
      expect(result.totalCount).toBe(2);

      const slugs = result.results.map((r) => r.skillSlug);
      expect(slugs).toContain('summarize');
      expect(slugs).toContain('translate');
    });

    it('preserves provenance with sourceRepositoryId, skillSlug, and folderPath', async () => {
      const result = await searchRepositories(deps, 'search', 1, 20);

      expect(result.results).toHaveLength(1);
      const webSearch = result.results[0];
      expect(webSearch.skillSlug).toBe('web-search');
      expect(webSearch.sourceRepositoryId).toBe('official');
      expect(webSearch.sourceRepositoryUrl).toBe(REPO_URL_A);
      expect(webSearch.sourceRepositoryLabel).toBe('Official');
      expect(webSearch.folderPath).toBe('skills/web-search');
    });

    it('paginates results', async () => {
      const page1 = await searchRepositories(deps, '', 1, 1);

      expect(page1.results).toHaveLength(1);
      expect(page1.totalCount).toBe(3);
      expect(page1.page).toBe(1);
      expect(page1.pageSize).toBe(1);
    });

    it('skips disabled repositories', async () => {
      await repoSourceRepo.put({ ...SOURCE_B, enabled: false });

      const result = await searchRepositories(deps, 'translate', 1, 20);

      expect(result.results).toHaveLength(0);
    });

    it('gracefully skips repositories with errors', async () => {
      deps.repositoryAdapter = createStubRepositoryAdapter({
        skills: {
          [REPO_URL_A]: [
            { name: 'web-search', description: 'Search', version: '1.0.0', author: 'a', folderPath: 'skills/web-search', tags: ['search'] },
          ],
        },
        errors: { [REPO_URL_B]: new Error('Network error') },
      });

      const result = await searchRepositories(deps, 'search', 1, 20);

      expect(result.results).toHaveLength(1);
      expect(result.results[0].skillSlug).toBe('web-search');
    });

    it('includes trust information from source', async () => {
      const result = await searchRepositories(deps, 'web-search', 1, 20);

      expect(result.results[0].trust.isOfficial).toBe(true);

      const customResult = await searchRepositories(deps, 'translate', 1, 20);
      expect(customResult.results[0].trust.isOfficial).toBe(false);
    });

    it('returns sourcesSummary with per-source status and counts', async () => {
      const result = await searchRepositories(deps, 'text', 1, 20);

      expect(result.sourcesSummary).toBeDefined();
      expect(result.sourcesSummary.length).toBeGreaterThanOrEqual(2);

      const officialStatus = result.sourcesSummary.find((s) => s.sourceId === 'official');
      expect(officialStatus).toBeDefined();
      expect(officialStatus!.status).toBe('success');
      expect(officialStatus!.resultCount).toBe(1); // 'summarize' matches 'text'

      const customStatus = result.sourcesSummary.find((s) => s.sourceId === 'custom-1');
      expect(customStatus).toBeDefined();
      expect(customStatus!.status).toBe('success');
      expect(customStatus!.resultCount).toBe(1); // 'translate' matches 'text'
    });

    it('marks errored source as error in sourcesSummary with errorMessage', async () => {
      deps.repositoryAdapter = createStubRepositoryAdapter({
        skills: { [REPO_URL_A]: defaultSkillsA },
        errors: { [REPO_URL_B]: new Error('Network error') },
      });

      const result = await searchRepositories(deps, 'search', 1, 20);

      const erroredStatus = result.sourcesSummary.find((s) => s.sourceId === 'custom-1');
      expect(erroredStatus).toBeDefined();
      expect(erroredStatus!.status).toBe('error');
      expect(erroredStatus!.resultCount).toBe(0);
      expect(erroredStatus!.errorMessage).toBe('Network error');
    });

    it('never deduplicates same skill slug across different sources', async () => {
      const sharedSkill: RepositorySkillEntry = {
        name: 'shared-skill', description: 'A shared skill', version: '1.0.0',
        author: 'author', folderPath: 'skills/shared-skill', tags: [],
      };

      deps.repositoryAdapter = createStubRepositoryAdapter({
        skills: {
          [REPO_URL_A]: [sharedSkill],
          [REPO_URL_B]: [{ ...sharedSkill, author: 'other-author' }],
        },
      });

      const result = await searchRepositories(deps, 'shared', 1, 20);

      expect(result.results).toHaveLength(2);
      expect(result.totalCount).toBe(2);

      const sourceIds = result.results.map((r) => r.sourceRepositoryId);
      expect(sourceIds).toContain('official');
      expect(sourceIds).toContain('custom-1');
    });

    it('sorts results by relevance then source priority', async () => {
      // 'web-search' exact name match in official (priority 0)
      // 'search-helper' name-contains match in custom (priority 100)
      // 'summarize' description has 'search' nowhere — not a match
      deps.repositoryAdapter = createStubRepositoryAdapter({
        skills: {
          [REPO_URL_A]: [
            { name: 'summarize', description: 'Search and summarize', version: '1.0.0', author: 'a', folderPath: 'skills/summarize', tags: [] },
          ],
          [REPO_URL_B]: [
            { name: 'web-search', description: 'Search the web', version: '1.0.0', author: 'b', folderPath: 'skills/web-search', tags: [] },
          ],
        },
      });

      const result = await searchRepositories(deps, 'web-search', 1, 20);

      // Exact name match should come first even though it's in the lower-priority custom source
      expect(result.results[0].skillSlug).toBe('web-search');
      expect(result.results[0].sourceRepositoryId).toBe('custom-1');
    });

    it('attaches lightweight compatibility when compatibilityRequirements present in entry', async () => {
      deps.repositoryAdapter = createStubRepositoryAdapter({
        skills: {
          [REPO_URL_A]: [
            { name: 'needs-fetch', description: 'Needs fetch', version: '1.0.0', author: 'a', folderPath: 'skills/needs-fetch', tags: [], compatibilityRequirements: ['fetch'] },
          ],
        },
      });

      const result = await searchRepositories(deps, 'fetch', 1, 20);

      expect(result.results).toHaveLength(1);
      expect(result.results[0].compatibility).not.toBeNull();
      expect(result.results[0].compatibility!.status).toBeDefined();
    });

    it('leaves compatibility null when compatibilityRequirements absent', async () => {
      const result = await searchRepositories(deps, 'web-search', 1, 20);

      expect(result.results).toHaveLength(1);
      expect(result.results[0].compatibility).toBeNull();
    });

    it('includes disabled sources in sourcesSummary with disabled status', async () => {
      await repoSourceRepo.put({ ...SOURCE_B, enabled: false });

      const result = await searchRepositories(deps, 'text', 1, 20);

      const disabledStatus = result.sourcesSummary.find((s) => s.sourceId === 'custom-1');
      expect(disabledStatus).toBeDefined();
      expect(disabledStatus!.status).toBe('disabled');
      expect(disabledStatus!.resultCount).toBe(0);
    });
  });

  describe('installFromRepository', () => {
    const approval = {
      approved: true,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    it('installs a skill from a specific repository by sourceRepositoryId and skillSlug', async () => {
      const result = await installFromRepository(
        deps,
        'official',
        'web-search',
        '2.0.0',
        approval,
      );

      expect(result.skillId).toBeDefined();
      expect(result.version).toBe('1.0.0');
      expect(result.sourceRepositoryId).toBe('official');
      expect(result.sourceRepositoryUrl).toBe(REPO_URL_A);

      const installed = await deps.installedSkillRepo.getAll();
      expect(installed).toHaveLength(1);
      expect(installed[0].sourceRepositoryId).toBe('official');
      expect(installed[0].sourceRepositoryUrl).toBe(REPO_URL_A);
      expect(installed[0].skillSlug).toBe('web-search');
    });

    it('sets isOfficial trust flag for official repository', async () => {
      await installFromRepository(deps, 'official', 'web-search', '2.0.0', approval);

      const packages = await deps.packageRepo.getAll();
      expect(packages).toHaveLength(1);
      expect(packages[0].trustMetadata?.isOfficial).toBe(true);
      expect(packages[0].trustMetadata?.repositoryStars).toBe(42);
      expect(packages[0].sourceRepositoryUrl).toBe(REPO_URL_A);
    });

    it('sets non-official trust flag for custom repository', async () => {
      await installFromRepository(deps, 'custom-1', 'translate', '1.0.0', approval);

      const packages = await deps.packageRepo.getAll();
      expect(packages).toHaveLength(1);
      expect(packages[0].trustMetadata?.isOfficial).toBe(false);
    });

    it('rejects duplicate skill installation', async () => {
      await installFromRepository(deps, 'official', 'web-search', '2.0.0', approval);

      await expect(
        installFromRepository(deps, 'official', 'web-search', '2.0.0', approval),
      ).rejects.toThrow('already installed');
    });

    it('rejects unapproved install', async () => {
      await expect(
        installFromRepository(
          deps,
          'official',
          'web-search',
          '2.0.0',
          { approved: false, acknowledgedPermissions: [], acknowledgedBindings: [], configurationAccepted: true },
        ),
      ).rejects.toThrow('approval rejected');
    });

    it('throws when source repository not found', async () => {
      await expect(
        installFromRepository(deps, 'nonexistent', 'web-search', '1.0.0', approval),
      ).rejects.toThrow('Repository source not found: nonexistent');
    });
  });

  describe('exportAsRepositoryArtifact', () => {
    const approval = {
      approved: true,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    it('exports skill with executionDefinition', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '2.0.0', approval);

      const artifact = await exportAsRepositoryArtifact(deps, skillId);

      expect(artifact.manifest).toHaveProperty('name');
      expect(artifact.manifest).toHaveProperty('capabilities');
      expect(artifact.execution).toHaveProperty('moduleSource');
      expect(artifact.executionDefinition).toHaveProperty('moduleSource');
      expect(artifact.docs).toBe('# Example Skill');
      expect(artifact.configSchema).toBeNull();
    });

    it('rejects export of private skills', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '2.0.0', approval);

      const pkg = await deps.packageRepo.get(skillId);
      if (pkg) {
        await deps.packageRepo.put({ ...pkg, sourceType: 'private' });
      }

      await expect(exportAsRepositoryArtifact(deps, skillId)).rejects.toThrow('Cannot export private skills');
    });

    it('throws when skill not found', async () => {
      await expect(exportAsRepositoryArtifact(deps, 'nonexistent' as UUIDv7)).rejects.toThrow(
        'Skill package not found',
      );
    });
  });

  describe('checkForRepositoryUpdates', () => {
    const approval = {
      approved: true,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    it('marks skills with newer versions as update_available', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '1.0.0', approval);

      deps.repositoryAdapter = createStubRepositoryAdapter({
        artifacts: {
          [`${REPO_URL_A}/web-search`]: makeTestArtifacts({ version: '2.0.0', name: 'web-search' }),
        },
      });

      await checkForRepositoryUpdates(deps);

      const pkg = await deps.packageRepo.get(skillId);
      expect(pkg?.lifecycleState).toBe('update_available');

      const records = await deps.installedSkillRepo.getAll();
      expect(records[0].latestVersion).toBe('2.0.0');
    });

    it('does not change state when version is current', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '1.0.0', approval);

      await checkForRepositoryUpdates(deps);

      const pkg = await deps.packageRepo.get(skillId);
      expect(pkg?.lifecycleState).toBe('installed');
    });

    it('gracefully skips unreachable repositories during update check', async () => {
      await installFromRepository(deps, 'official', 'web-search', '1.0.0', approval);

      deps.repositoryAdapter = createStubRepositoryAdapter({
        errors: { [REPO_URL_A]: new Error('Network error') },
      });

      // Should not throw
      await checkForRepositoryUpdates(deps);
    });
  });

  describe('createRepositoryInstallPlan', () => {
    it('builds an install plan for a repository skill', async () => {
      const plan = await createRepositoryInstallPlan(deps, 'official', 'web-search');

      expect(plan.sourceRepositoryId).toBe('official');
      expect(plan.skillRef.skillSlug).toBe('web-search');
      expect(plan.skillRef.sourceRepositoryId).toBe('official');
      expect(plan.skillRef.sourceRepositoryUrl).toBe(REPO_URL_A);
      expect(plan.compatibilityReport).toBeDefined();
      expect(plan.compatibilityReport.status).toBeDefined();
      expect(plan.trustReport).toBeDefined();
      expect(plan.trustReport.isOfficial).toBe(true);
      expect(plan.trustReport.repositoryStars).toBe(42);
    });

    it('throws when source repository not found', async () => {
      await expect(
        createRepositoryInstallPlan(deps, 'nonexistent', 'web-search'),
      ).rejects.toThrow('Repository source not found: nonexistent');
    });
  });

  describe('updateFromRepository', () => {
    const approval = {
      approved: true,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    it('creates update record with repository provenance', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '1.0.0', approval);

      deps.repositoryAdapter = createStubRepositoryAdapter({
        artifacts: {
          [`${REPO_URL_A}/web-search`]: makeTestArtifacts({ version: '2.0.0', name: 'web-search' }),
        },
      });

      const updateRecord = await updateFromRepository(deps, skillId);

      expect(updateRecord.id).toBeDefined();
      expect(updateRecord.skillId).toBe(skillId);
      expect(updateRecord.sourceRepositoryId).toBe('official');
      expect(updateRecord.sourceRepositoryUrl).toBe(REPO_URL_A);
      expect(updateRecord.fromVersion).toBe('1.0.0');
      expect(updateRecord.toVersion).toBe('2.0.0');
      expect(updateRecord.changesDescription).toContain('1.0.0');
      expect(updateRecord.changesDescription).toContain('2.0.0');
      expect(updateRecord.updatedAt).toBe(ts);
    });

    it('updates the installed record version', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '1.0.0', approval);

      deps.repositoryAdapter = createStubRepositoryAdapter({
        artifacts: {
          [`${REPO_URL_A}/web-search`]: makeTestArtifacts({ version: '2.0.0', name: 'web-search' }),
        },
      });

      await updateFromRepository(deps, skillId);

      const record = await deps.installedSkillRepo.get(skillId);
      expect(record?.installedVersion).toBe('2.0.0');
      expect(record?.latestVersion).toBe('2.0.0');
    });

    it('throws when skill not found', async () => {
      await expect(updateFromRepository(deps, 'nonexistent' as UUIDv7)).rejects.toThrow(
        'Marketplace skill not found',
      );
    });
  });

  describe('preparePublicationPayload', () => {
    const approval = {
      approved: true,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    it('creates a publication payload', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '1.0.0', approval);

      const payload = await preparePublicationPayload(deps, skillId, 'web-search-skill');

      expect(payload.slug).toBe('web-search-skill');
      expect(payload.version).toBe('1.0.0');
      expect(payload.manifest).toHaveProperty('name');
      expect(payload.manifest).toHaveProperty('capabilities');
      expect(payload.executionDefinition).toHaveProperty('moduleSource');
      expect(payload.docs).toBe('# Example Skill');
      expect(payload.author).toBe('test-author');
      expect(payload.description).toBe('An example skill');
    });

    it('rejects publication of private skills', async () => {
      const { skillId } = await installFromRepository(deps, 'official', 'web-search', '1.0.0', approval);

      const pkg = await deps.packageRepo.get(skillId);
      if (pkg) {
        await deps.packageRepo.put({ ...pkg, sourceType: 'private' });
      }

      await expect(preparePublicationPayload(deps, skillId, 'slug')).rejects.toThrow(
        'Cannot publish private skills',
      );
    });

    it('throws when skill not found', async () => {
      await expect(preparePublicationPayload(deps, 'nonexistent' as UUIDv7, 'slug')).rejects.toThrow(
        'Skill package not found',
      );
    });
  });

  describe('computeSearchRelevance', () => {
    it('ranks exact name match above name-contains match', () => {
      const exact = computeSearchRelevance({ name: 'web-search', description: 'desc' }, 'web-search', 0);
      const contains = computeSearchRelevance({ name: 'advanced-web-search', description: 'desc' }, 'web-search', 0);

      expect(exact).toBeLessThan(contains);
    });

    it('ranks name-contains match above description-only match', () => {
      const nameContains = computeSearchRelevance({ name: 'my-search-tool', description: 'desc' }, 'search', 0);
      const descOnly = computeSearchRelevance({ name: 'finder', description: 'search the web' }, 'search', 0);

      expect(nameContains).toBeLessThan(descOnly);
    });

    it('uses source priority as tiebreaker within same relevance tier', () => {
      const highPriority = computeSearchRelevance({ name: 'search', description: 'desc' }, 'search', 0);
      const lowPriority = computeSearchRelevance({ name: 'search', description: 'desc' }, 'search', 100);

      expect(highPriority).toBeLessThan(lowPriority);
    });

    it('empty query returns base score using source priority only', () => {
      const high = computeSearchRelevance({ name: 'anything', description: 'desc' }, '', 0);
      const low = computeSearchRelevance({ name: 'anything', description: 'desc' }, '', 100);

      expect(high).toBeLessThan(low);
    });
  });
});
