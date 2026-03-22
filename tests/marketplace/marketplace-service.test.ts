import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString } from '@/types';
import {
  search,
  getSkillDetails,
  evaluateCompatibility,
  createInstallPlan,
  approveInstallPlan,
  installSkill,
  updateSkill,
  disableMarketplaceSkill,
  forkSkill,
  preparePublishPayload,
  checkForUpdates,
  type MarketplaceServiceDeps,
} from '@/lib/marketplace/marketplace-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { makeSkillPackage, makeSkillManifest } from '../skills/skill-test-helpers';
import {
  makeMarketplaceSkillRef,
  makeMarketplaceSkillDetails,
  makeSkillExportPackage,
  makeInstalledSkillRecord,
  createStubRemoteAdapter,
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemorySkillPackageRepo,
  createInMemorySkillDraftRepo,
  resetMarketplaceIdCounter,
  mpTs,
} from './marketplace-test-helpers';

let idCounter = 0;
const mockIdGen = (): UUIDv7 =>
  `01942e8f-b000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-07-15T12:00:00.000Z' as IsoDateString;

function createDeps(
  overrides: Partial<MarketplaceServiceDeps> = {},
): MarketplaceServiceDeps {
  return {
    remoteAdapter: createStubRemoteAdapter(),
    installedSkillRepo: createInMemoryInstalledSkillRepo(),
    updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
    cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
    packageRepo: createInMemorySkillPackageRepo(),
    draftRepo: createInMemorySkillDraftRepo(),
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

// ─── 3a: search ───

describe('search', () => {
  it('delegates to remote adapter with query, filters, and pagination', async () => {
    const ref = makeMarketplaceSkillRef({ name: 'weather-skill' });
    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        searchResults: {
          query: 'weather',
          results: [ref],
          totalCount: 1,
          page: 1,
          pageSize: 10,
        },
      }),
    });

    const result = await search(deps, 'weather', null, 1, 10);

    expect(result.query).toBe('weather');
    expect(result.results).toHaveLength(1);
    expect(result.results[0].name).toBe('weather-skill');
    expect(result.totalCount).toBe(1);
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(10);
  });

  it('returns empty results when remote adapter throws', async () => {
    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        searchError: new Error('Network error'),
      }),
    });

    const result = await search(deps, 'anything', null, 1, 10);

    expect(result.results).toHaveLength(0);
    expect(result.totalCount).toBe(0);
  });

  it('caches results in MarketplaceCachedMetaRepository', async () => {
    const ref = makeMarketplaceSkillRef();
    const cachedMetaRepo = createInMemoryMarketplaceCachedMetaRepo();
    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        searchResults: {
          query: 'test',
          results: [ref],
          totalCount: 1,
          page: 1,
          pageSize: 10,
        },
      }),
      cachedMetaRepo,
    });

    await search(deps, 'test', null, 1, 10);

    const cached = await cachedMetaRepo.getAll();
    expect(cached).toHaveLength(1);
    expect(cached[0].marketplaceId).toBe(ref.marketplaceId);
  });
});

// ─── 3b: getSkillDetails ───

describe('getSkillDetails', () => {
  it('returns full details with trust report from remote adapter', async () => {
    const details = makeMarketplaceSkillDetails();
    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({ skillDetails: details }),
    });

    const result = await getSkillDetails(deps, details.ref.marketplaceId);

    expect(result.ref.marketplaceId).toBe(details.ref.marketplaceId);
    expect(result.trust.verified).toBe(true);
    expect(result.publisher.name).toBe('Test Publisher');
  });

  it('throws when marketplaceId not found', async () => {
    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        detailsError: new Error('Not found'),
      }),
    });

    await expect(getSkillDetails(deps, 'nonexistent')).rejects.toThrow('Not found');
  });
});

// ─── 3c: evaluateCompatibility ───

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

// ─── 3d: installSkill ───

describe('installSkill', () => {
  it('creates SkillPackage with sourceType marketplace and correct marketplaceId', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-001' });
    const details = makeMarketplaceSkillDetails({ ref, latestVersion: '1.0.0' });
    const exportPkg = makeSkillExportPackage({ name: ref.name, version: '1.0.0' });
    const packageRepo = createInMemorySkillPackageRepo();

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: details,
        skillPackage: exportPkg,
      }),
      packageRepo,
    });

    const plan = await createInstallPlan(deps, 'mp-install-001');
    const result = await installSkill(deps, 'mp-install-001', approveInstallPlan(plan));

    expect(result.version).toBe('1.0.0');
    const pkg = await packageRepo.get(result.skillId);
    expect(pkg).toBeDefined();
    expect(pkg!.sourceType).toBe('marketplace');
    expect(pkg!.marketplaceId).toBe('mp-install-001');
  });

  it('creates InstalledSkillRecord with version info', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-002' });
    const details = makeMarketplaceSkillDetails({ ref, latestVersion: '1.0.0' });
    const exportPkg = makeSkillExportPackage({ version: '1.0.0' });
    const installedSkillRepo = createInMemoryInstalledSkillRepo();

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: details,
        skillPackage: exportPkg,
      }),
      installedSkillRepo,
    });

    const plan = await createInstallPlan(deps, 'mp-install-002');
    const result = await installSkill(deps, 'mp-install-002', approveInstallPlan(plan));

    const record = await installedSkillRepo.get(result.skillId);
    expect(record).toBeDefined();
    expect(record!.marketplaceId).toBe('mp-install-002');
    expect(record!.installedVersion).toBe('1.0.0');
  });

  it('registers skill in SkillRegistry', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-003' });
    const details = makeMarketplaceSkillDetails({ ref });
    const exportPkg = makeSkillExportPackage();
    const skillRegistry = createSkillRegistry();

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: details,
        skillPackage: exportPkg,
      }),
      skillRegistry,
    });

    const plan = await createInstallPlan(deps, 'mp-install-003');
    const result = await installSkill(deps, 'mp-install-003', approveInstallPlan(plan));

    const resolved = skillRegistry.resolve(result.skillId);
    expect(resolved).toBeDefined();
    expect(resolved!.package.sourceType).toBe('marketplace');
  });

  it('sets trustMetadata on SkillPackage', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-004' });
    const details = makeMarketplaceSkillDetails({
      ref,
      trust: {
        skillId: 'mp-install-004',
        verified: true,
        installCount: 500,
        rating: 4.8,
        ratingCount: 50,
        lastAuditedAt: mpTs,
        securityStatus: 'audited',
      },
    });
    const exportPkg = makeSkillExportPackage();
    const packageRepo = createInMemorySkillPackageRepo();

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: details,
        skillPackage: exportPkg,
      }),
      packageRepo,
    });

    const plan = await createInstallPlan(deps, 'mp-install-004');
    const result = await installSkill(deps, 'mp-install-004', approveInstallPlan(plan));

    const pkg = await packageRepo.get(result.skillId);
    expect(pkg!.trustMetadata).toBeDefined();
    expect(pkg!.trustMetadata!.verified).toBe(true);
    expect(pkg!.trustMetadata!.installCount).toBe(500);
  });

  it('rejects installation when compatibility report has blockers', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-005' });
    const details = makeMarketplaceSkillDetails({
      ref,
      manifest: makeSkillManifest(),
      requiredBindings: [],
    });
    const exportPkg = makeSkillExportPackage({
      requiredTools: ['tool-that-does-not-exist'],
    });

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: {
          ...details,
          manifest: makeSkillManifest(),
        },
        skillPackage: exportPkg,
      }),
    });

    const plan = await createInstallPlan(deps, 'mp-install-005');
    await expect(installSkill(deps, 'mp-install-005', approveInstallPlan(plan))).rejects.toThrow(
      /incompatible/i,
    );
  });

  it('throws when skill already installed', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-006' });
    const details = makeMarketplaceSkillDetails({ ref });
    const exportPkg = makeSkillExportPackage();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();
    await installedSkillRepo.put(
      makeInstalledSkillRecord({
        skillId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
        marketplaceId: 'mp-install-006',
      }),
    );

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: details,
        skillPackage: exportPkg,
      }),
      installedSkillRepo,
    });

    const plan = await createInstallPlan(deps, 'mp-install-006');
    await expect(installSkill(deps, 'mp-install-006', approveInstallPlan(plan))).rejects.toThrow(
      /already installed/i,
    );
  });

  it('requires explicit install approval for permissions, bindings, and configuration', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-007' });
    const details = makeMarketplaceSkillDetails({
      ref,
      latestVersion: '1.0.0',
      requiredBindings: ['OPENAI_API_KEY'],
      manifest: makeSkillManifest({
        permissions: [
          { type: 'network', scope: 'https://api.example.com/*', description: 'Remote access' },
        ],
      }),
    });
    const exportPkg = makeSkillExportPackage({ configSchema: { type: 'object' } });

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: details,
        skillPackage: exportPkg,
      }),
    });

    const plan = await createInstallPlan(deps, 'mp-install-007');
    await expect(
      installSkill(deps, 'mp-install-007', {
        approved: true,
        acknowledgedPermissions: [],
        acknowledgedBindings: [],
        configurationAccepted: false,
      }),
    ).rejects.toThrow(/approval/i);

    const result = await installSkill(deps, 'mp-install-007', approveInstallPlan(plan));
    expect(result.version).toBe('1.0.0');
  });
});

describe('createInstallPlan', () => {
  it('surfaces compatibility and trust metadata in plan before install', async () => {
    const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-plan-001' });
    const details = makeMarketplaceSkillDetails({
      ref,
      requiredBindings: ['OPENAI_API_KEY'],
      trust: {
        skillId: 'mp-plan-001',
        verified: false,
        installCount: 2,
        rating: 3.5,
        ratingCount: 2,
        lastAuditedAt: null,
        securityStatus: 'unaudited',
      },
      manifest: makeSkillManifest({
        permissions: [
          { type: 'network', scope: 'https://api.example.com/*', description: 'Remote access' },
        ],
      }),
    });
    const exportPkg = makeSkillExportPackage({ configSchema: { type: 'object' } });
    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({ skillDetails: details, skillPackage: exportPkg }),
    });

    const plan = await createInstallPlan(deps, 'mp-plan-001');

    expect(plan.skillRef.marketplaceId).toBe('mp-plan-001');
    expect(plan.compatibilityReport.status).toBe('compatible');
    expect(plan.trustReport.securityStatus).toBe('unaudited');
    expect(plan.requiredBindings).toEqual(['OPENAI_API_KEY']);
    expect(plan.requiredPermissions).toEqual(['network:https://api.example.com/*']);
    expect(plan.requiresConfiguration).toBe(true);
  });
});

// ─── 3e: updateSkill ───

describe('updateSkill', () => {
  it('fetches new version and updates SkillPackage', async () => {
    const skillId = mockIdGen();
    const marketplaceId = 'mp-update-001';
    const packageRepo = createInMemorySkillPackageRepo();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();
    const updateRecordRepo = createInMemorySkillUpdateRecordRepo();

    const existingPkg = makeSkillPackage({
      id: skillId,
      name: 'updatable-skill',
      version: '1.0.0',
      sourceType: 'marketplace',
      marketplaceId,
      config: { customSetting: true },
    });
    await packageRepo.put(existingPkg);
    await installedSkillRepo.put(
      makeInstalledSkillRecord({
        skillId,
        marketplaceId,
        installedVersion: '1.0.0',
      }),
    );

    const newExport = makeSkillExportPackage({
      version: '1.1.0',
      steps: [{ type: 'return', value: 'updated' }],
    });

    const skillRegistry = createSkillRegistry();
    skillRegistry.register(existingPkg);

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillPackage: newExport,
        latestVersion: '1.1.0',
      }),
      packageRepo,
      installedSkillRepo,
      updateRecordRepo,
      skillRegistry,
    });

    const record = await updateSkill(deps, skillId);

    expect(record.fromVersion).toBe('1.0.0');
    expect(record.toVersion).toBe('1.1.0');

    const updatedPkg = await packageRepo.get(skillId);
    expect(updatedPkg!.version).toBe('1.1.0');
    expect(updatedPkg!.config).toEqual({ customSetting: true });
  });

  it('creates SkillUpdateRecord', async () => {
    const skillId = mockIdGen();
    const marketplaceId = 'mp-update-002';
    const packageRepo = createInMemorySkillPackageRepo();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();
    const updateRecordRepo = createInMemorySkillUpdateRecordRepo();

    await packageRepo.put(
      makeSkillPackage({
        id: skillId,
        version: '1.0.0',
        sourceType: 'marketplace',
        marketplaceId,
      }),
    );
    await installedSkillRepo.put(
      makeInstalledSkillRecord({ skillId, marketplaceId, installedVersion: '1.0.0' }),
    );

    const skillRegistry = createSkillRegistry();
    skillRegistry.register((await packageRepo.get(skillId))!);

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({
        skillPackage: makeSkillExportPackage({ version: '2.0.0' }),
        latestVersion: '2.0.0',
      }),
      packageRepo,
      installedSkillRepo,
      updateRecordRepo,
      skillRegistry,
    });

    await updateSkill(deps, skillId);

    const records = await updateRecordRepo.getBySkillId(skillId);
    expect(records).toHaveLength(1);
    expect(records[0].fromVersion).toBe('1.0.0');
    expect(records[0].toVersion).toBe('2.0.0');
  });

  it('throws when skill not installed', async () => {
    const deps = createDeps();

    await expect(
      updateSkill(deps, '01942e8f-0000-7000-8000-000000000099' as UUIDv7),
    ).rejects.toThrow(/not found/i);
  });
});

// ─── 3f: disableMarketplaceSkill ───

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
    skillRegistry.register(pkg);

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

// ─── 3g: forkSkill ───

describe('forkSkill', () => {
  it('creates SkillDraft copy with sourceType local', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();
    const draftRepo = createInMemorySkillDraftRepo();

    const pkg = makeSkillPackage({
      id: skillId,
      name: 'forked-skill',
      sourceType: 'marketplace',
      lifecycleState: 'installed',
      manifest: makeSkillManifest({ capabilities: ['data-fetch'] }),
      steps: [{ type: 'return', value: 'original' }],
      configSchema: { type: 'object' },
    });
    await packageRepo.put(pkg);

    const deps = createDeps({ packageRepo, draftRepo });

    const draft = await forkSkill(deps, skillId);

    expect(draft.sourceType).toBe('local');
    expect(draft.name).toBe('forked-skill');
    expect(draft.steps).toEqual([{ type: 'return', value: 'original' }]);
    expect(draft.manifest).toEqual(
      makeSkillManifest({ capabilities: ['data-fetch'] }),
    );
    expect(draft.configSchema).toEqual({ type: 'object' });
  });

  it('sets authorship origin to user', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();
    const draftRepo = createInMemorySkillDraftRepo();

    await packageRepo.put(
      makeSkillPackage({ id: skillId, sourceType: 'marketplace', lifecycleState: 'installed' }),
    );

    const deps = createDeps({ packageRepo, draftRepo });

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

// ─── 3h: preparePublishPayload ───

describe('preparePublishPayload', () => {
  it('converts SkillPackage to publishable format', async () => {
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

    const deps = createDeps({
      packageRepo,
      remoteAdapter: createStubRemoteAdapter({
        publishResult: { payload: { name: 'publishable-skill' }, valid: true, errors: [] },
      }),
    });

    const result = await preparePublishPayload(deps, skillId);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects private skills', async () => {
    const skillId = mockIdGen();
    const packageRepo = createInMemorySkillPackageRepo();

    await packageRepo.put(
      makeSkillPackage({ id: skillId, sourceType: 'private', lifecycleState: 'ready' }),
    );

    const deps = createDeps({ packageRepo });

    await expect(preparePublishPayload(deps, skillId)).rejects.toThrow(/private/i);
  });
});

// ─── 3i: checkForUpdates ───

describe('checkForUpdates', () => {
  it('sets lifecycle state to update_available when newer version exists', async () => {
    const skillId = mockIdGen();
    const marketplaceId = 'mp-check-001';
    const packageRepo = createInMemorySkillPackageRepo();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();

    const pkg = makeSkillPackage({
      id: skillId,
      version: '1.0.0',
      sourceType: 'marketplace',
      marketplaceId,
      lifecycleState: 'installed',
    });
    await packageRepo.put(pkg);
    await installedSkillRepo.put(
      makeInstalledSkillRecord({ skillId, marketplaceId, installedVersion: '1.0.0' }),
    );

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({ latestVersion: '2.0.0' }),
      packageRepo,
      installedSkillRepo,
    });

    await checkForUpdates(deps);

    const updated = await packageRepo.get(skillId);
    expect(updated!.lifecycleState).toBe('update_available');

    const record = await installedSkillRepo.get(skillId);
    expect(record!.latestVersion).toBe('2.0.0');
  });

  it('leaves state unchanged when already on latest', async () => {
    const skillId = mockIdGen();
    const marketplaceId = 'mp-check-002';
    const packageRepo = createInMemorySkillPackageRepo();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();

    const pkg = makeSkillPackage({
      id: skillId,
      version: '1.0.0',
      sourceType: 'marketplace',
      marketplaceId,
      lifecycleState: 'installed',
    });
    await packageRepo.put(pkg);
    await installedSkillRepo.put(
      makeInstalledSkillRecord({ skillId, marketplaceId, installedVersion: '1.0.0' }),
    );

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({ latestVersion: '1.0.0' }),
      packageRepo,
      installedSkillRepo,
    });

    await checkForUpdates(deps);

    const updated = await packageRepo.get(skillId);
    expect(updated!.lifecycleState).toBe('installed');
  });

  it('updates lastCheckedAt on InstalledSkillRecord', async () => {
    const skillId = mockIdGen();
    const marketplaceId = 'mp-check-003';
    const packageRepo = createInMemorySkillPackageRepo();
    const installedSkillRepo = createInMemoryInstalledSkillRepo();

    await packageRepo.put(
      makeSkillPackage({
        id: skillId,
        version: '1.0.0',
        sourceType: 'marketplace',
        marketplaceId,
        lifecycleState: 'installed',
      }),
    );
    await installedSkillRepo.put(
      makeInstalledSkillRecord({
        skillId,
        marketplaceId,
        installedVersion: '1.0.0',
        lastCheckedAt: mpTs,
      }),
    );

    const deps = createDeps({
      remoteAdapter: createStubRemoteAdapter({ latestVersion: '1.0.0' }),
      packageRepo,
      installedSkillRepo,
    });

    await checkForUpdates(deps);

    const record = await installedSkillRepo.get(skillId);
    expect(record!.lastCheckedAt).toBe('2025-07-15T12:00:00.000Z');
  });
});
