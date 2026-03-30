import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, MarketplaceRepositorySource } from '@/types';
import {
  evaluateCompatibility,
  createRepositoryInstallPlan,
  approveInstallPlan,
  installFromRepository,
  updateFromRepository,
  disableMarketplaceSkill,
  forkSkill,
  preparePublicationPayload,
  searchRepositories,
  type MarketplaceServiceDeps,
} from '@/lib/marketplace/marketplace-service';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { makeSkillPackage, makeSkillManifest } from '../skills/skill-test-helpers';
import {
  makeInstalledSkillRecord,
  makeSkillExportPackage,
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemorySkillPackageRepo,
  resetMarketplaceIdCounter,
  mpTs,
} from './marketplace-test-helpers';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import type { RepositorySourceRepository } from '@/lib/db/repositories/interfaces';
import type { RepositorySkillArtifacts, RepositoryMetadata, RepositorySkillEntry, RepositorySourceKind } from '@/types/marketplace-repository';
import type { SkillPlatformDeps } from '@/lib/skills/skill-platform-service';

let idCounter = 0;
const mockIdGen = (): UUIDv7 =>
  `01942e8f-b000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-07-15T12:00:00.000Z' as IsoDateString;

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
    fetchArtifactsError?: Error;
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
      if (config.fetchArtifactsError) throw config.fetchArtifactsError;
      if (!config.fetchArtifactsResult) throw new Error('No artifacts configured');
      return config.fetchArtifactsResult;
    },
    async getRepositoryMetadata(_repoUrl: string): Promise<RepositoryMetadata> {
      return config.metadataResult ?? { stars: 42, lastCommitAt: mpTs };
    },
  };
}

function makeRepositorySkillArtifacts(
  overrides: Partial<RepositorySkillArtifacts> = {},
): RepositorySkillArtifacts {
  return {
    manifest: makeSkillManifest(),
    moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
    docs: null,
    configSchema: null,
    version: '1.0.0',
    author: 'test-author',
    name: 'test-skill',
    description: 'A test skill',
    ...overrides,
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
    idGen: mockIdGen,
    tsGen: mockTsGen,
    ...overrides,
  };
}

beforeEach(() => {
  idCounter = 0;
  resetMarketplaceIdCounter();
});

// --- evaluateCompatibility ---

describe('evaluateCompatibility', () => {
  it('returns compatible when all requirements met', () => {
    const deps = createDeps();
    const manifest = makeSkillManifest({ compatibilityRequirements: [] });

    const report = evaluateCompatibility(deps, manifest, []);

    expect(report.status).toBe('compatible');
    expect(report.blockers).toHaveLength(0);
    expect(report.warnings).toHaveLength(0);
  });

  it('returns incompatible with blockers when tools missing', () => {
    const deps = createDeps();
    const manifest = makeSkillManifest();

    const report = evaluateCompatibility(deps, manifest, ['nonexistent-tool']);

    expect(report.status).toBe('incompatible');
    expect(report.blockers.length).toBeGreaterThan(0);
    expect(report.blockers[0]).toContain('nonexistent-tool');
  });

  it('returns partially_compatible with warnings for unknown requirements', () => {
    const deps = createDeps();
    const manifest = makeSkillManifest({
      compatibilityRequirements: ['unknown-feature'],
    });

    const report = evaluateCompatibility(deps, manifest, []);

    expect(report.status).toBe('partially_compatible');
    expect(report.warnings.length).toBeGreaterThan(0);
  });
});

// --- createRepositoryInstallPlan ---

describe('createRepositoryInstallPlan', () => {
  it('creates install plan from repository source and skill slug', async () => {
    const source = makeRepositorySource({ id: 'repo-plan-001' });
    const artifacts = makeRepositorySkillArtifacts({
      name: 'plan-skill',
      version: '2.0.0',
      manifest: makeSkillManifest({
        permissions: [
          { kind: 'network', scope: 'https://api.example.com/*', description: 'Remote access' },
        ],
        requiredBindings: [
          { name: 'OPENAI_API_KEY', scope: 'global', description: 'API key', required: true },
        ],
      }),
      configSchema: { type: 'object' },
    });

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({
        fetchArtifactsResult: artifacts,
        metadataResult: { stars: 100, lastCommitAt: mpTs },
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
    });

    const plan = await createRepositoryInstallPlan(deps, 'repo-plan-001', 'plan-skill');

    expect(plan.sourceRepositoryId).toBe('repo-plan-001');
    expect(plan.skillRef.skillSlug).toBe('plan-skill');
    expect(plan.skillRef.sourceRepositoryId).toBe('repo-plan-001');
    expect(plan.compatibilityReport.status).toBe('compatible');
    expect(plan.trustReport.securityStatus).toBe('unaudited');
    expect(plan.trustReport.repositoryStars).toBe(100);
    expect(plan.requiredBindings).toEqual(['OPENAI_API_KEY']);
    expect(plan.requiredPermissions).toEqual(['network:https://api.example.com/*']);
    expect(plan.requiresConfiguration).toBe(true);
  });

  it('throws when repository source not found', async () => {
    const deps = createDeps();

    await expect(
      createRepositoryInstallPlan(deps, 'nonexistent', 'some-skill'),
    ).rejects.toThrow(/not found/i);
  });
});

// --- installFromRepository ---

describe('installFromRepository', () => {
  it('creates SkillPackage with sourceType marketplace and correct sourceRepositoryUrl', async () => {
    const source = makeRepositorySource({ id: 'repo-install-001' });
    const artifacts = makeRepositorySkillArtifacts({
      name: 'install-skill',
      version: '1.0.0',
    });
    const packageRepo = createInMemorySkillPackageRepo();

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({ fetchArtifactsResult: artifacts }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      packageRepo,
    });

    const plan = await createRepositoryInstallPlan(deps, 'repo-install-001', 'install-skill');
    const result = await installFromRepository(
      deps,
      'repo-install-001',
      'install-skill',
      'latest',
      approveInstallPlan(plan),
    );

    expect(result.version).toBe('1.0.0');
    expect(result.sourceRepositoryId).toBe('repo-install-001');
    expect(result.sourceRepositoryUrl).toBe(source.remoteUrl);
    const pkg = await packageRepo.get(result.skillId);
    expect(pkg).toBeDefined();
    expect(pkg!.sourceType).toBe('marketplace');
    expect(pkg!.sourceRepositoryUrl).toBe(source.remoteUrl);
  });

  it('creates InstalledSkillRecord with sourceRepositoryId and skillSlug', async () => {
    const source = makeRepositorySource({ id: 'repo-install-002' });
    const artifacts = makeRepositorySkillArtifacts({ version: '1.0.0' });
    const installedSkillRepo = createInMemoryInstalledSkillRepo();

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({ fetchArtifactsResult: artifacts }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      installedSkillRepo,
    });

    const plan = await createRepositoryInstallPlan(deps, 'repo-install-002', 'test-skill');
    const result = await installFromRepository(
      deps,
      'repo-install-002',
      'test-skill',
      'latest',
      approveInstallPlan(plan),
    );

    const record = await installedSkillRepo.get(result.skillId);
    expect(record).toBeDefined();
    expect(record!.sourceRepositoryId).toBe('repo-install-002');
    expect(record!.skillSlug).toBe('test-skill');
    expect(record!.installedVersion).toBe('1.0.0');
  });

  it('registers skill in SkillRegistry', async () => {
    const source = makeRepositorySource({ id: 'repo-install-003' });
    const artifacts = makeRepositorySkillArtifacts();
    const skillRegistry = createSkillRegistry();

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({ fetchArtifactsResult: artifacts }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      skillRegistry,
    });

    const plan = await createRepositoryInstallPlan(deps, 'repo-install-003', 'test-skill');
    const result = await installFromRepository(
      deps,
      'repo-install-003',
      'test-skill',
      'latest',
      approveInstallPlan(plan),
    );

    const resolved = skillRegistry.resolve(result.skillId);
    expect(resolved).toBeDefined();
    expect(resolved!.package.sourceType).toBe('marketplace');
  });

  it('sets trustMetadata on SkillPackage', async () => {
    const source = makeRepositorySource({ id: 'repo-install-004', isOfficial: true });
    const artifacts = makeRepositorySkillArtifacts();
    const packageRepo = createInMemorySkillPackageRepo();

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({
        fetchArtifactsResult: artifacts,
        metadataResult: { stars: 500, lastCommitAt: mpTs },
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      packageRepo,
    });

    const plan = await createRepositoryInstallPlan(deps, 'repo-install-004', 'test-skill');
    const result = await installFromRepository(
      deps,
      'repo-install-004',
      'test-skill',
      'latest',
      approveInstallPlan(plan),
    );

    const pkg = await packageRepo.get(result.skillId);
    expect(pkg!.trustMetadata).toBeDefined();
    expect(pkg!.trustMetadata!.verified).toBe(false);
    expect(pkg!.trustMetadata!.repositoryStars).toBe(500);
    expect(pkg!.trustMetadata!.isOfficial).toBe(true);
  });

  it('rejects installation when compatibility report has blockers', async () => {
    const source = makeRepositorySource({ id: 'repo-install-005' });
    const artifacts = makeRepositorySkillArtifacts({
      manifest: makeSkillManifest({
        compatibilityRequirements: [],
        permissions: [],
        requiredBindings: [],
      }),
    });

    // First call for plan, second for install - install fetches again
    // We need the install's compatibility check to fail, so add a required tool that doesn't exist
    const artifactsWithBadTool: RepositorySkillArtifacts = {
      ...artifacts,
      manifest: {
        ...artifacts.manifest,
        compatibilityRequirements: [],
      },
    };

    // The actual check is on requiredTools passed to evaluateCompatibility during install
    // installFromRepository calls evaluateCompatibility with manifest.compatibilityRequirements
    // To trigger incompatible, we need a tool reference that's missing
    // Looking at the code: evaluateCompatibility passes requiredTools to checkSkillCompatibility
    // which checks tools against the toolRegistry
    // But installFromRepository uses manifest.compatibilityRequirements as requiredTools
    // Actually re-reading: it passes manifest.compatibilityRequirements
    // To get incompatible we need the checkSkillCompatibility to find missing tools
    // Bridge capability requirement that the bridge does not support triggers incompatible blocker
    const badArtifacts = makeRepositorySkillArtifacts({
      manifest: makeSkillManifest({
        compatibilityRequirements: ['system_tools'],
        permissions: [],
        requiredBindings: [],
      }),
    });

    const disconnectedPlatformDeps: SkillPlatformDeps = {
      getBridgeActivationState: () => 'disconnected',
      getBridgePlatform: () => null,
      getBrowserPlatform: () => 'macos',
      getBridgeCapabilities: () => [],
    };

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({ fetchArtifactsResult: badArtifacts }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      platformDeps: disconnectedPlatformDeps,
    });

    const plan = await createRepositoryInstallPlan(deps, 'repo-install-005', 'test-skill');
    await expect(
      installFromRepository(
        deps,
        'repo-install-005',
        'test-skill',
        'latest',
        approveInstallPlan(plan),
      ),
    ).rejects.toThrow(/incompatible/i);
  });

  it('throws when skill already installed', async () => {
    const source = makeRepositorySource({ id: 'repo-install-006' });
    const artifacts = makeRepositorySkillArtifacts();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();

    await installedSkillRepo.put(
      makeInstalledSkillRecord({
        skillId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
        sourceRepositoryId: 'repo-install-006',
        sourceRepositoryUrl: source.remoteUrl,
        skillSlug: 'test-skill',
      }),
    );

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({ fetchArtifactsResult: artifacts }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      installedSkillRepo,
    });

    const plan = await createRepositoryInstallPlan(deps, 'repo-install-006', 'test-skill');
    await expect(
      installFromRepository(
        deps,
        'repo-install-006',
        'test-skill',
        'latest',
        approveInstallPlan(plan),
      ),
    ).rejects.toThrow(/already installed/i);
  });
});

// --- updateFromRepository ---

describe('updateFromRepository', () => {
  it('fetches new version and updates SkillPackage', async () => {
    const skillId = mockIdGen();
    const source = makeRepositorySource({ id: 'repo-update-001' });
    const packageRepo = createInMemorySkillPackageRepo();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();
    const updateRecordRepo = createInMemorySkillUpdateRecordRepo();

    const existingPkg = makeSkillPackage({
      id: skillId,
      name: 'updatable-skill',
      version: '1.0.0',
      sourceType: 'marketplace',
      sourceRepositoryUrl: source.remoteUrl,
      config: { customSetting: true },
    });
    await packageRepo.put(existingPkg);
    await installedSkillRepo.put(
      makeInstalledSkillRecord({
        skillId,
        sourceRepositoryId: 'repo-update-001',
        sourceRepositoryUrl: source.remoteUrl,
        skillSlug: 'updatable-skill',
        installedVersion: '1.0.0',
      }),
    );

    const newArtifacts = makeRepositorySkillArtifacts({
      version: '1.1.0',
      moduleSource: 'export async function execute(args, host) { return "updated"; }',
    });

    const skillRegistry = createSkillRegistry();
    skillRegistry.registerLegacy(existingPkg);

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({ fetchArtifactsResult: newArtifacts }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      packageRepo,
      installedSkillRepo,
      updateRecordRepo,
      skillRegistry,
    });

    const record = await updateFromRepository(deps, skillId);

    expect(record.fromVersion).toBe('1.0.0');
    expect(record.toVersion).toBe('1.1.0');

    const updatedPkg = await packageRepo.get(skillId);
    expect(updatedPkg!.version).toBe('1.1.0');
    expect(updatedPkg!.config).toEqual({ customSetting: true });
  });

  it('creates SkillUpdateRecord', async () => {
    const skillId = mockIdGen();
    const source = makeRepositorySource({ id: 'repo-update-002' });
    const packageRepo = createInMemorySkillPackageRepo();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();
    const updateRecordRepo = createInMemorySkillUpdateRecordRepo();

    await packageRepo.put(
      makeSkillPackage({
        id: skillId,
        version: '1.0.0',
        sourceType: 'marketplace',
        sourceRepositoryUrl: source.remoteUrl,
      }),
    );
    await installedSkillRepo.put(
      makeInstalledSkillRecord({
        skillId,
        sourceRepositoryId: 'repo-update-002',
        sourceRepositoryUrl: source.remoteUrl,
        skillSlug: 'test-skill',
        installedVersion: '1.0.0',
      }),
    );

    const skillRegistry = createSkillRegistry();
    skillRegistry.registerLegacy((await packageRepo.get(skillId))!);

    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({
        fetchArtifactsResult: makeRepositorySkillArtifacts({ version: '2.0.0' }),
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      packageRepo,
      installedSkillRepo,
      updateRecordRepo,
      skillRegistry,
    });

    await updateFromRepository(deps, skillId);

    const records = await updateRecordRepo.getBySkillId(skillId);
    expect(records).toHaveLength(1);
    expect(records[0].fromVersion).toBe('1.0.0');
    expect(records[0].toVersion).toBe('2.0.0');
    expect(records[0].sourceRepositoryId).toBe('repo-update-002');
  });

  it('throws when skill not found', async () => {
    const deps = createDeps();

    await expect(
      updateFromRepository(deps, '01942e8f-0000-7000-8000-000000000099' as UUIDv7),
    ).rejects.toThrow(/not found/i);
  });
});

// --- disableMarketplaceSkill ---

describe('disableMarketplaceSkill', () => {
  it('disables skill and unregisters from registry', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();
    const skillRegistry = createSkillRegistry();

    const pkg = makeSkillPackage({
      id: skillId,
      sourceType: 'marketplace',
      lifecycleState: 'installed',
    });
    await packageRepo.put(pkg);
    skillRegistry.registerLegacy(pkg);

    const deps = createDeps({ packageRepo, skillRegistry });

    const disabled = await disableMarketplaceSkill(deps, skillId);

    expect(disabled.lifecycleState).toBe('disabled');
    expect(skillRegistry.resolve(skillId)).toBeUndefined();
  });

  it('throws when skill not found', async () => {
    const deps = createDeps();

    await expect(
      disableMarketplaceSkill(deps, '01942e8f-0000-7000-8000-000000000099' as UUIDv7),
    ).rejects.toThrow(/not found/i);
  });
});

// --- forkSkill ---

describe('forkSkill', () => {
  it('creates SkillPackage draft copy with sourceType local', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();

    const pkg = makeSkillPackage({
      id: skillId,
      name: 'forked-skill',
      sourceType: 'marketplace',
      lifecycleState: 'installed',
      manifest: makeSkillManifest({ capabilities: ['data-fetch'] }),
      moduleSource: 'export async function execute(args, host) { return "original"; }',
      configSchema: { type: 'object' },
    });
    await packageRepo.put(pkg);

    const deps = createDeps({ packageRepo });

    const draft = await forkSkill(deps, skillId);

    expect(draft.sourceType).toBe('local');
    expect(draft.name).toBe('forked-skill');
    expect(draft.moduleSource).toContain('original');
    expect(draft.manifest).toEqual(
      makeSkillManifest({ capabilities: ['data-fetch'] }),
    );
    expect(draft.configSchema).toEqual({ type: 'object' });
  });

  it('sets authorship origin to user', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();

    await packageRepo.put(
      makeSkillPackage({ id: skillId, sourceType: 'marketplace', lifecycleState: 'installed' }),
    );

    const deps = createDeps({ packageRepo });

    const draft = await forkSkill(deps, skillId);

    expect(draft.authorship.origin).toBe('user');
  });

  it('throws when marketplace skill not found', async () => {
    const deps = createDeps();

    await expect(
      forkSkill(deps, '01942e8f-0000-7000-8000-000000000099' as UUIDv7),
    ).rejects.toThrow(/not found/i);
  });
});

// --- preparePublicationPayload ---

describe('preparePublicationPayload', () => {
  it('converts SkillPackage to publishable payload', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();

    await packageRepo.put(
      makeSkillPackage({
        id: skillId,
        name: 'publishable-skill',
        sourceType: 'local',
        lifecycleState: 'ready',
      }),
    );

    const deps = createDeps({ packageRepo });

    const result = await preparePublicationPayload(deps, skillId, 'publishable-skill');

    expect(result.slug).toBe('publishable-skill');
    expect(result.version).toBeDefined();
    expect(result.manifest).toBeDefined();
    expect(result.executionDefinition).toBeDefined();
  });

  it('rejects private skills', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();

    await packageRepo.put(
      makeSkillPackage({ id: skillId, sourceType: 'private', lifecycleState: 'ready' }),
    );

    const deps = createDeps({ packageRepo });

    await expect(preparePublicationPayload(deps, skillId, 'private-skill')).rejects.toThrow(
      /private/i,
    );
  });
});

// --- source-aware install/update/fork flows ---

describe('source-aware install/update/fork flows', () => {
  it('install rejects missing repository source', async () => {
    const deps = createDeps({
      repositorySourceRepo: createInMemoryRepositorySourceRepo([]),
    });
    const approval = { approved: true, acknowledgedPermissions: [], acknowledgedBindings: [], configurationAccepted: true };

    await expect(
      installFromRepository(deps, 'nonexistent-source-id', 'some-skill', '1.0.0', approval),
    ).rejects.toThrow(/repository source not found/i);
  });

  it('installed skill preserves source repository metadata in both package and record', async () => {
    const source = makeRepositorySource({
      id: 'custom-repo-1',
      label: 'Custom Repo',
      kind: 'custom',
      remoteUrl: 'https://github.com/custom-org/skills',
      isOfficial: false,
    });
    const artifacts = makeRepositorySkillArtifacts({
      name: 'weather-skill',
      version: '2.0.0',
      author: 'custom-author',
    });
    const adapter = createStubRepositoryAdapter({ fetchArtifactsResult: artifacts });
    const installedSkillRepo = createInMemoryInstalledSkillRepo();
    const packageRepo = createInMemorySkillPackageRepo();

    const deps = createDeps({
      repositoryAdapter: adapter,
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      installedSkillRepo,
      packageRepo,
    });
    const approval = { approved: true, acknowledgedPermissions: [], acknowledgedBindings: [], configurationAccepted: true };

    const result = await installFromRepository(deps, 'custom-repo-1', 'weather-skill', '2.0.0', approval);

    expect(result.sourceRepositoryId).toBe('custom-repo-1');
    expect(result.sourceRepositoryUrl).toBe('https://github.com/custom-org/skills');

    const record = await installedSkillRepo.get(result.skillId);
    expect(record).toBeDefined();
    expect(record!.sourceRepositoryId).toBe('custom-repo-1');
    expect(record!.sourceRepositoryUrl).toBe('https://github.com/custom-org/skills');
    expect(record!.skillSlug).toBe('weather-skill');

    const pkg = await packageRepo.get(result.skillId);
    expect(pkg).toBeDefined();
    expect(pkg!.sourceRepositoryUrl).toBe('https://github.com/custom-org/skills');
    expect(pkg!.sourceType).toBe('marketplace');
  });

  it('update checks compare against correct source repository', async () => {
    const source = makeRepositorySource({
      id: 'source-A',
      remoteUrl: 'https://github.com/org-a/skills',
    });
    const v1Artifacts = makeRepositorySkillArtifacts({ version: '1.0.0', name: 'my-skill' });
    const v2Artifacts = makeRepositorySkillArtifacts({ version: '2.0.0', name: 'my-skill' });

    let callCount = 0;
    const adapter: MarketplaceRepositoryAdapter = {
      async listSkills() { return []; },
      async getSkillManifest() { throw new Error('Not configured'); },
      async getSkillExecution() { throw new Error('Not configured'); },
      async getSkillDocs() { return null; },
      async fetchSkillArtifacts(repoUrl: string, _slug: string, _version: string) {
        callCount++;
        // First call is install, second is update
        if (callCount <= 1) return v1Artifacts;
        expect(repoUrl).toBe('https://github.com/org-a/skills');
        return v2Artifacts;
      },
      async getRepositoryMetadata() { return { stars: 10, lastCommitAt: mpTs }; },
    };

    const deps = createDeps({
      repositoryAdapter: adapter,
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
    });
    const approval = { approved: true, acknowledgedPermissions: [], acknowledgedBindings: [], configurationAccepted: true };

    const installResult = await installFromRepository(deps, 'source-A', 'my-skill', '1.0.0', approval);

    const updateRecord = await updateFromRepository(deps, installResult.skillId);

    expect(updateRecord.sourceRepositoryId).toBe('source-A');
    expect(updateRecord.sourceRepositoryUrl).toBe('https://github.com/org-a/skills');
    expect(updateRecord.fromVersion).toBe('1.0.0');
    expect(updateRecord.toVersion).toBe('2.0.0');
  });

  it('fork creates local editable draft with origin metadata', async () => {
    const source = makeRepositorySource({
      id: 'fork-source',
      remoteUrl: 'https://github.com/org/repo',
    });
    const artifacts = makeRepositorySkillArtifacts({
      name: 'forkable-skill',
      version: '3.0.0',
    });
    const adapter = createStubRepositoryAdapter({ fetchArtifactsResult: artifacts });

    const deps = createDeps({
      repositoryAdapter: adapter,
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
    });
    const approval = { approved: true, acknowledgedPermissions: [], acknowledgedBindings: [], configurationAccepted: true };

    const installResult = await installFromRepository(deps, 'fork-source', 'forkable-skill', '3.0.0', approval);
    const draft = await forkSkill(deps, installResult.skillId);

    expect(draft.sourceType).toBe('local');
    expect(draft.forkedFrom).toEqual({
      sourceRepositoryId: 'fork-source',
      sourceRepositoryUrl: 'https://github.com/org/repo',
      skillSlug: 'forkable-skill',
      originalVersion: '3.0.0',
    });
  });

  it('fork of non-marketplace skill sets forkedFrom to null', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();
    await packageRepo.put(
      makeSkillPackage({ id: skillId, sourceType: 'local', sourceRepositoryUrl: null }),
    );

    const deps = createDeps({ packageRepo });

    const draft = await forkSkill(deps, skillId);

    expect(draft.sourceType).toBe('local');
    expect(draft.forkedFrom).toBeNull();
  });

  it('remote repository unavailability does not break already installed local skills', async () => {
    const source = makeRepositorySource({ id: 'flaky-source' });
    const artifacts = makeRepositorySkillArtifacts({ version: '1.0.0', name: 'stable-skill' });

    let shouldFail = false;
    const adapter: MarketplaceRepositoryAdapter = {
      async listSkills() { if (shouldFail) throw new Error('Network error'); return []; },
      async getSkillManifest() { throw new Error('Not configured'); },
      async getSkillExecution() { throw new Error('Not configured'); },
      async getSkillDocs() { return null; },
      async fetchSkillArtifacts() {
        if (shouldFail) throw new Error('Network error');
        return artifacts;
      },
      async getRepositoryMetadata() {
        if (shouldFail) throw new Error('Network error');
        return { stars: 10, lastCommitAt: mpTs };
      },
    };

    const packageRepo = createInMemorySkillPackageRepo();
    const deps = createDeps({
      repositoryAdapter: adapter,
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      packageRepo,
    });
    const approval = { approved: true, acknowledgedPermissions: [], acknowledgedBindings: [], configurationAccepted: true };

    const installResult = await installFromRepository(deps, 'flaky-source', 'stable-skill', '1.0.0', approval);

    // Now make the remote unavailable
    shouldFail = true;

    // checkForRepositoryUpdates should not crash
    const { checkForRepositoryUpdates } = await import('@/lib/marketplace/marketplace-service');
    await expect(checkForRepositoryUpdates(deps)).resolves.not.toThrow();

    // Installed package is still accessible
    const pkg = await packageRepo.get(installResult.skillId);
    expect(pkg).toBeDefined();
    expect(pkg!.name).toBe('stable-skill');
    expect(pkg!.lifecycleState).toBe('installed');
  });

  it('installation works from declarative artifact folders without package.json', async () => {
    const source = makeRepositorySource({ id: 'declarative-source' });
    // Artifacts have no package.json reference — just manifest, steps, docs
    const artifacts = makeRepositorySkillArtifacts({
      name: 'declarative-skill',
      version: '1.0.0',
      configSchema: null,
      docs: 'Some docs',
    });
    const adapter = createStubRepositoryAdapter({ fetchArtifactsResult: artifacts });

    const deps = createDeps({
      repositoryAdapter: adapter,
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
    });
    const approval = { approved: true, acknowledgedPermissions: [], acknowledgedBindings: [], configurationAccepted: true };

    const result = await installFromRepository(deps, 'declarative-source', 'declarative-skill', '1.0.0', approval);

    expect(result.skillId).toBeDefined();
    expect(result.version).toBe('1.0.0');

    const pkg = await deps.packageRepo.get(result.skillId);
    expect(pkg).toBeDefined();
    expect(pkg!.name).toBe('declarative-skill');
    expect(pkg!.docs).toBe('Some docs');
  });

  it('install validates approval permissions and bindings', async () => {
    const source = makeRepositorySource({ id: 'strict-source' });
    const artifacts = makeRepositorySkillArtifacts({
      manifest: makeSkillManifest({
        permissions: [{ kind: 'network', scope: 'api.example.com', description: 'API access' }],
        requiredBindings: [{ name: 'api-key', scope: 'vault', description: 'API key', required: true }],
      }),
    });
    const adapter = createStubRepositoryAdapter({ fetchArtifactsResult: artifacts });

    const deps = createDeps({
      repositoryAdapter: adapter,
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
    });

    // Approval missing acknowledged permissions
    const badApproval = {
      approved: true,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    await expect(
      installFromRepository(deps, 'strict-source', 'guarded-skill', '1.0.0', badApproval),
    ).rejects.toThrow(/missing required permissions/i);
  });

  it('install rejects unapproved approval', async () => {
    const source = makeRepositorySource({ id: 'any-source' });
    const artifacts = makeRepositorySkillArtifacts();
    const adapter = createStubRepositoryAdapter({ fetchArtifactsResult: artifacts });

    const deps = createDeps({
      repositoryAdapter: adapter,
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
    });

    const rejection = {
      approved: false,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    await expect(
      installFromRepository(deps, 'any-source', 'some-skill', '1.0.0', rejection),
    ).rejects.toThrow(/rejected/i);
  });
});

// --- Platform & bridge compatibility ---

function makePlatformDeps(overrides: Partial<SkillPlatformDeps> = {}): SkillPlatformDeps {
  return {
    getBridgeActivationState: () => 'connected',
    getBridgePlatform: () => 'macos',
    getBrowserPlatform: () => 'macos',
    getBridgeCapabilities: () => ['system_tools', 'system_info', 'tool_install_recipes', 'command_permissions', 'tray_mode', 'health', 'version', 'mcp_proxy', 'filesystem', 'awake'],
    ...overrides,
  };
}

describe('platform and bridge compatibility in evaluateCompatibility', () => {
  it('marks platform-incompatible skill as incompatible', () => {
    const deps = createDeps({
      platformDeps: makePlatformDeps({
        getBridgePlatform: () => 'windows',
      }),
    });
    const manifest = makeSkillManifest({ supportedPlatforms: ['macos'] });
    const report = evaluateCompatibility(deps, manifest, []);
    expect(report.status).toBe('incompatible');
    expect(report.blockers.some((b) => b.includes('windows'))).toBe(true);
  });

  it('marks bridge-required skill without bridge as incompatible', () => {
    const deps = createDeps({
      platformDeps: makePlatformDeps({
        getBridgeActivationState: () => 'not_configured',
        getBridgePlatform: () => null,
      }),
    });
    const manifest = makeSkillManifest({ bridgeRequirement: 'required' });
    const report = evaluateCompatibility(deps, manifest, []);
    expect(report.status).toBe('incompatible');
    expect(report.blockers.some((b) => b.includes('Bridge'))).toBe(true);
  });

  it('marks bridge-optional skill without bridge as partially_compatible', () => {
    const deps = createDeps({
      platformDeps: makePlatformDeps({
        getBridgeActivationState: () => 'disconnected',
        getBridgePlatform: () => null,
      }),
    });
    const manifest = makeSkillManifest({ bridgeRequirement: 'optional' });
    const report = evaluateCompatibility(deps, manifest, []);
    expect(report.status).toBe('partially_compatible');
    expect(report.warnings.some((w) => w.includes('bridge'))).toBe(true);
  });

  it('returns compatible when platform matches and no bridge requirement', () => {
    const deps = createDeps({
      platformDeps: makePlatformDeps(),
    });
    const manifest = makeSkillManifest({ supportedPlatforms: ['macos', 'linux'] });
    const report = evaluateCompatibility(deps, manifest, []);
    expect(report.status).toBe('compatible');
  });

  it('returns compatible when bridge is connected and has required capability', () => {
    const deps = createDeps({
      platformDeps: makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgeCapabilities: () => ['system_tools', 'system_info'],
      }),
    });
    const manifest = makeSkillManifest({
      compatibilityRequirements: ['system_tools'],
      bridgeRequirement: 'required',
    });
    const report = evaluateCompatibility(deps, manifest, []);
    expect(report.status).toBe('compatible');
    expect(report.blockers).toHaveLength(0);
  });

  it('does not produce false tool-registry blocker for bridge capability requirements', () => {
    const deps = createDeps({
      platformDeps: makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgeCapabilities: () => ['system_tools'],
      }),
    });
    const manifest = makeSkillManifest({
      compatibilityRequirements: ['system_tools'],
    });
    const report = evaluateCompatibility(deps, manifest, []);
    expect(report.blockers.some((b) => b.includes('Required tool'))).toBe(false);
  });
});

describe('platform filtering in searchRepositories', () => {
  it('marks platform-incompatible search results', async () => {
    const source = makeRepositorySource();
    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({
        listSkillsResult: [{
          name: 'macos-only-skill',
          description: 'A macOS skill',
          version: '1.0.0',
          author: 'test',
          folderPath: 'skills/macos-only-skill',
          tags: ['macos'],
          supportedPlatforms: ['macos'],
          bridgeRequirement: 'required',
        }],
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      platformDeps: makePlatformDeps({
        getBridgeActivationState: () => 'connected',
        getBridgePlatform: () => 'windows',
      }),
    });

    const result = await searchRepositories(deps, '', 1, 10);
    expect(result.results).toHaveLength(1);
    expect(result.results[0].compatibility?.status).toBe('incompatible');
  });

  it('marks bridge-required results as incompatible when bridge absent', async () => {
    const source = makeRepositorySource();
    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({
        listSkillsResult: [{
          name: 'bridge-skill',
          description: 'Needs bridge',
          version: '1.0.0',
          author: 'test',
          folderPath: 'skills/bridge-skill',
          tags: [],
          bridgeRequirement: 'required',
        }],
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      platformDeps: makePlatformDeps({
        getBridgeActivationState: () => 'not_configured',
        getBridgePlatform: () => null,
        getBrowserPlatform: () => 'macos',
      }),
    });

    const result = await searchRepositories(deps, '', 1, 10);
    expect(result.results[0].compatibility?.status).toBe('incompatible');
  });
});

describe('platform guard in installFromRepository', () => {
  it('blocks install of platform-incompatible skill', async () => {
    const source = makeRepositorySource();
    const deps = createDeps({
      repositoryAdapter: createStubRepositoryAdapter({
        fetchArtifactsResult: makeRepositorySkillArtifacts({
          manifest: makeSkillManifest({ supportedPlatforms: ['linux'] }),
        }),
      }),
      repositorySourceRepo: createInMemoryRepositorySourceRepo([source]),
      platformDeps: makePlatformDeps({
        getBridgePlatform: () => 'macos',
      }),
    });

    const approval = {
      approved: true,
      acknowledgedPermissions: [],
      acknowledgedBindings: [],
      configurationAccepted: true,
    };

    await expect(
      installFromRepository(deps, source.id, 'linux-skill', '1.0.0', approval),
    ).rejects.toThrow(/incompatible/i);
  });
});
