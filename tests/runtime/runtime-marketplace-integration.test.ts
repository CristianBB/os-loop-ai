import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent, MarketplaceRepositorySource } from '@/types';
import type { RepositorySkillEntry, RepositorySkillArtifacts, RepositoryMetadata, RepositorySourceKind } from '@/types/marketplace-repository';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import { createMarketplaceDecisionHandler } from '@/lib/marketplace/marketplace-decision-handler';
import type { MarketplaceServiceDeps } from '@/lib/marketplace/marketplace-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { makeSkillManifest } from '../skills/skill-test-helpers';
import {
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemorySkillPackageRepo,
  createInMemorySkillDraftRepo,
  resetMarketplaceIdCounter,
  mpTs,
} from '../marketplace/marketplace-test-helpers';
import {
  StubLlmProvider,
  StubEmbeddingProvider,
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
  StubMemoryEntryRepository,
  makeAgentStateBundle,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';

// ─── Helpers ───

let idCounter = 0;
const mockIdGen = (): UUIDv7 =>
  `01942e8f-e000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-08-01T12:00:00.000Z' as IsoDateString;

function createInMemoryRepositorySourceRepo(
  initial: MarketplaceRepositorySource[] = [],
): RepositorySourceRepository {
  const store = new Map<string, MarketplaceRepositorySource>();
  for (const s of initial) store.set(s.id, s);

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

function makeRepositorySource(
  overrides: Partial<MarketplaceRepositorySource> = {},
): MarketplaceRepositorySource {
  return {
    id: 'repo-int-001',
    label: 'Integration Test Repo',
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
    skills?: Record<string, RepositorySkillEntry[]>;
    fetchArtifactsResult?: RepositorySkillArtifacts;
    metadataResult?: RepositoryMetadata;
    errors?: Record<string, Error>;
  } = {},
): MarketplaceRepositoryAdapter {
  return {
    async listSkills(repoUrl: string): Promise<RepositorySkillEntry[]> {
      if (config.errors?.[repoUrl]) throw config.errors[repoUrl];
      return config.skills?.[repoUrl] ?? [];
    },
    async getSkillManifest() { throw new Error('Not configured'); },
    async getSkillExecution() { throw new Error('Not configured'); },
    async getSkillDocs() { return null; },
    async fetchSkillArtifacts(_repoUrl: string, _skillSlug: string, _version: string): Promise<RepositorySkillArtifacts> {
      if (!config.fetchArtifactsResult) throw new Error('No artifacts configured');
      return config.fetchArtifactsResult;
    },
    async getRepositoryMetadata(_repoUrl: string): Promise<RepositoryMetadata> {
      return config.metadataResult ?? { stars: 42, lastCommitAt: mpTs };
    },
  };
}

function collectEvents(eventBus: ReturnType<typeof createRuntimeEventBus>): RuntimeEvent[] {
  const events: RuntimeEvent[] = [];
  eventBus.subscribeAll((e) => events.push(e));
  return events;
}

import type { AgentDecision } from '@/types';

interface IntegrationTestDeps {
  skillRegistry: ReturnType<typeof createSkillRegistry>;
  toolRegistry: ReturnType<typeof createToolRegistry>;
  marketplaceServiceDeps: MarketplaceServiceDeps;
}

function createIntegrationDeps(
  adapter: MarketplaceRepositoryAdapter,
  repositorySourceRepo: RepositorySourceRepository,
): IntegrationTestDeps {
  const skillRegistry = createSkillRegistry();
  const toolRegistry = createToolRegistry();
  return {
    skillRegistry,
    toolRegistry,
    marketplaceServiceDeps: {
      repositoryAdapter: adapter,
      repositorySourceRepo,
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),
      draftRepo: createInMemorySkillDraftRepo(),
      skillRegistry,
      toolRegistry,
      idGen: mockIdGen,
      tsGen: mockTsGen,
    },
  };
}

async function runWithDecisions(
  decisionBatches: AgentDecision[][],
  integrationDeps: IntegrationTestDeps,
) {
  const eventBus = createRuntimeEventBus({
    idGen: mockIdGen,
    tsGen: mockTsGen,
  });
  const events = collectEvents(eventBus);

  const marketplaceDecisionHandler = createMarketplaceDecisionHandler({
    marketplaceServiceDeps: integrationDeps.marketplaceServiceDeps,
  });

  const decisionHandler = {
    async handleTool() {
      return { type: 'tool' as const, toolId: '', result: null, error: null, duration: 0 };
    },
    async handleSkill() {
      return { type: 'skill' as const, skillId: '', result: null, error: null, duration: 0 };
    },
    async handleMarketplaceSearch(d: Parameters<typeof marketplaceDecisionHandler.handleMarketplaceSearch>[0]) {
      return marketplaceDecisionHandler.handleMarketplaceSearch(d);
    },
    async handleSkillInstall(d: Parameters<typeof marketplaceDecisionHandler.handleSkillInstall>[0]) {
      return marketplaceDecisionHandler.handleSkillInstall(d);
    },
    async handleSkillGenerateLocal() {
      return { type: 'skill_generate_local' as const, skillId: mockIdGen(), skillName: 'generated-skill' };
    },
    async handleSkillUpdateLocal(d: { skillId: string }) {
      return { type: 'skill_update_local' as const, skillId: d.skillId, newVersion: '1.0.1' };
    },
    async handleSelfModifyDocument(d: { documentType: string }) {
      return { type: 'self_modify_document' as const, documentType: d.documentType as 'user_model', newVersion: 1 };
    },
  };

  const llmProvider = new StubLlmProvider(decisionBatches);

  const result = await executeRun(
    {
      runRepo: new StubAgentRunRepository(),
      runStepRepo: new StubAgentRunStepRepository(),
      messageRepo: new StubConversationMessageRepository(),
      checkpointRepo: new StubCheckpointSummaryRepository(),
      memoryRepo: new StubMemoryEntryRepository(),
      llmProvider,
      embeddingProvider: new StubEmbeddingProvider(),
      eventBus,
      decisionHandler,
      agentState: makeAgentStateBundle(),
      agentId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
      toolSummaries: [],
      skillSummaries: [],
      compactionConfig: { maxMessages: 40, preserveRecentCount: 10 },
      summarizer: async () => ({
        turnRangeStart: 0,
        turnRangeEnd: 0,
        summary: 'summary',
        goals: [],
        unresolvedItems: [],
        learnedPreferences: [],
        referencedTools: [],
        referencedSkills: [],
        extractedMemoryCandidates: [],
      }),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    },
    '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    'user_message',
    'test objective',
    [],
    [],
    [],
  );

  return { result, events };
}

// ─── Tests ───

beforeEach(() => {
  idCounter = 0;
  resetMarketplaceIdCounter();
});

describe('runtime marketplace integration', () => {
  it('marketplace search returns results from repository adapter', async () => {
    const source = makeRepositorySource({ id: 'repo-int-search-001' });
    const repoUrl = source.remoteUrl;
    const adapter = createStubRepositoryAdapter({
      skills: {
        [repoUrl]: [
          { name: 'skill-a', description: 'Skill A', version: '1.0.0', author: 'a', folderPath: 'skills/skill-a', tags: ['search'] },
          { name: 'skill-b', description: 'Skill B', version: '2.0.0', author: 'b', folderPath: 'skills/skill-b', tags: ['search'] },
        ],
      },
    });
    const repoSourceRepo = createInMemoryRepositorySourceRepo([source]);
    const deps = createIntegrationDeps(adapter, repoSourceRepo);

    const { events } = await runWithDecisions(
      [
        [{ type: 'marketplace_search', query: 'skill', filters: null }],
        [{ type: 'finalize_run' }],
      ],
      deps,
    );

    const searchCompleted = events.find((e) => e.type === 'marketplace.search.completed');
    expect(searchCompleted).toBeDefined();
    const payload = searchCompleted!.payload as { resultCount: number; results: unknown[]; sourcesSummary: Array<{ sourceId: string; status: string; resultCount: number }> };
    expect(payload.resultCount).toBe(2);
    expect(payload.results).toHaveLength(2);
    expect(payload.sourcesSummary).toHaveLength(1);
    expect(payload.sourcesSummary[0].sourceId).toBe('repo-int-search-001');
    expect(payload.sourcesSummary[0].status).toBe('success');
    expect(payload.sourcesSummary[0].resultCount).toBe(2);
  });

  it('install from repository preserves provenance in events', async () => {
    const source = makeRepositorySource({ id: 'repo-int-install-001' });
    const artifacts: RepositorySkillArtifacts = {
      manifest: makeSkillManifest(),
      steps: [{ type: 'return', value: 'done' }],
      executionDefinition: null,
      docs: null,
      configSchema: null,
      version: '1.0.0',
      author: 'test',
      name: 'install-test-skill',
      description: 'A test skill',
    };
    const adapter = createStubRepositoryAdapter({ fetchArtifactsResult: artifacts });
    const repoSourceRepo = createInMemoryRepositorySourceRepo([source]);
    const deps = createIntegrationDeps(adapter, repoSourceRepo);

    const { events } = await runWithDecisions(
      [
        [{ type: 'skill_install', sourceRepositoryId: 'repo-int-install-001', skillSlug: 'install-test-skill' }],
        [{ type: 'finalize_run' }],
      ],
      deps,
    );

    const installStarted = events.find((e) => e.type === 'skill.install.started');
    expect(installStarted).toBeDefined();
    const startedPayload = installStarted!.payload as { sourceRepositoryId: string; sourceRepositoryUrl: string };
    expect(startedPayload.sourceRepositoryId).toBe('repo-int-install-001');

    const installCompleted = events.find((e) => e.type === 'skill.install.completed');
    expect(installCompleted).toBeDefined();
    const completedPayload = installCompleted!.payload as { sourceRepositoryId: string; sourceRepositoryUrl: string; version: string };
    expect(completedPayload.sourceRepositoryId).toBe('repo-int-install-001');
    expect(completedPayload.sourceRepositoryUrl).toBe(source.remoteUrl);
    expect(completedPayload.version).toBe('1.0.0');
  });

  it('generate local after empty search emits fallbackAfterSearch: true', async () => {
    const source = makeRepositorySource({ id: 'repo-int-fallback-001' });
    const adapter = createStubRepositoryAdapter({
      skills: { [source.remoteUrl]: [] },
    });
    const repoSourceRepo = createInMemoryRepositorySourceRepo([source]);
    const deps = createIntegrationDeps(adapter, repoSourceRepo);

    const { events } = await runWithDecisions(
      [
        [{ type: 'marketplace_search', query: 'nonexistent', filters: null }],
        [{ type: 'skill_generate_local', description: 'Generate something', constraints: [] }, { type: 'finalize_run' }],
      ],
      deps,
    );

    const generateStarted = events.find((e) => e.type === 'skill.generate.started');
    expect(generateStarted).toBeDefined();
    const payload = generateStarted!.payload as { description: string; fallbackAfterSearch: boolean };
    expect(payload.fallbackAfterSearch).toBe(true);
  });

  it('generate local without prior search emits fallbackAfterSearch: false', async () => {
    const adapter = createStubRepositoryAdapter();
    const repoSourceRepo = createInMemoryRepositorySourceRepo();
    const deps = createIntegrationDeps(adapter, repoSourceRepo);

    const { events } = await runWithDecisions(
      [
        [{ type: 'skill_generate_local', description: 'Direct generation', constraints: [] }, { type: 'finalize_run' }],
      ],
      deps,
    );

    const generateStarted = events.find((e) => e.type === 'skill.generate.started');
    expect(generateStarted).toBeDefined();
    const payload = generateStarted!.payload as { description: string; fallbackAfterSearch: boolean };
    expect(payload.fallbackAfterSearch).toBe(false);
  });

  it('repository unavailability degrades gracefully', async () => {
    const source = makeRepositorySource({ id: 'repo-int-error-001' });
    const adapter = createStubRepositoryAdapter({
      errors: { [source.remoteUrl]: new Error('Network failure') },
    });
    const repoSourceRepo = createInMemoryRepositorySourceRepo([source]);
    const deps = createIntegrationDeps(adapter, repoSourceRepo);

    const { events } = await runWithDecisions(
      [
        [{ type: 'marketplace_search', query: 'anything', filters: null }],
        [{ type: 'skill_generate_local', description: 'Fallback after error', constraints: [] }, { type: 'finalize_run' }],
      ],
      deps,
    );

    const searchCompleted = events.find((e) => e.type === 'marketplace.search.completed');
    expect(searchCompleted).toBeDefined();
    const searchPayload = searchCompleted!.payload as { resultCount: number; sourcesSummary: Array<{ sourceId: string; status: string; errorMessage?: string }> };
    expect(searchPayload.resultCount).toBe(0);
    expect(searchPayload.sourcesSummary).toHaveLength(1);
    expect(searchPayload.sourcesSummary[0].status).toBe('error');

    const generateStarted = events.find((e) => e.type === 'skill.generate.started');
    expect(generateStarted).toBeDefined();
    const genPayload = generateStarted!.payload as { fallbackAfterSearch: boolean };
    expect(genPayload.fallbackAfterSearch).toBe(true);
  });

  it('multi-repository search aggregates results', async () => {
    const sourceA = makeRepositorySource({
      id: 'repo-int-multi-001',
      label: 'Repo A',
      remoteUrl: 'https://github.com/org-a/skills',
    });
    const sourceB = makeRepositorySource({
      id: 'repo-int-multi-002',
      label: 'Repo B',
      kind: 'custom',
      remoteUrl: 'https://github.com/org-b/skills',
      isOfficial: false,
      priority: 2,
    });
    const adapter = createStubRepositoryAdapter({
      skills: {
        [sourceA.remoteUrl]: [
          { name: 'alpha-skill', description: 'Alpha search', version: '1.0.0', author: 'a', folderPath: 'skills/alpha-skill', tags: ['search'] },
        ],
        [sourceB.remoteUrl]: [
          { name: 'beta-skill', description: 'Beta search', version: '1.0.0', author: 'b', folderPath: 'skills/beta-skill', tags: ['search'] },
        ],
      },
    });
    const repoSourceRepo = createInMemoryRepositorySourceRepo([sourceA, sourceB]);
    const deps = createIntegrationDeps(adapter, repoSourceRepo);

    const { events } = await runWithDecisions(
      [
        [{ type: 'marketplace_search', query: 'search', filters: null }],
        [{ type: 'finalize_run' }],
      ],
      deps,
    );

    const searchCompleted = events.find((e) => e.type === 'marketplace.search.completed');
    expect(searchCompleted).toBeDefined();
    const payload = searchCompleted!.payload as { resultCount: number; results: unknown[]; sourcesSummary: Array<{ sourceId: string; status: string; resultCount: number }> };
    expect(payload.resultCount).toBe(2);
    expect(payload.sourcesSummary).toHaveLength(2);

    const sourceIds = payload.sourcesSummary.map((s) => s.sourceId);
    expect(sourceIds).toContain('repo-int-multi-001');
    expect(sourceIds).toContain('repo-int-multi-002');
    expect(payload.sourcesSummary.every((s) => s.status === 'success')).toBe(true);
  });
});
