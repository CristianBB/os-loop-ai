import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString } from '@/types';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createMarketplaceDecisionHandler } from '@/lib/marketplace/marketplace-decision-handler';
import type { MarketplaceServiceDeps } from '@/lib/marketplace/marketplace-service';
import { makeSkillPackage, makeSkillManifest } from '../skills/skill-test-helpers';
import {
  makeMarketplaceSkillRef,
  makeMarketplaceSkillDetails,
  makeSkillExportPackage,
  createStubRemoteAdapter,
  createInMemoryInstalledSkillRepo,
  createInMemorySkillUpdateRecordRepo,
  createInMemoryMarketplaceCachedMetaRepo,
  createInMemorySkillPackageRepo,
  createInMemorySkillDraftRepo,
  resetMarketplaceIdCounter,
} from './marketplace-test-helpers';

let idCounter = 0;
const mockIdGen = (): UUIDv7 =>
  `01942e8f-d000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-07-25T12:00:00.000Z' as IsoDateString;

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
    skillRegistry.register(pkg);

    const matches = skillRegistry.resolveByCapability('weather-lookup');
    expect(matches).toHaveLength(1);
    expect(matches[0].package.name).toBe('local-weather');
  });

  it('searches marketplace when no installed skill matches', async () => {
    const skillRegistry = createSkillRegistry();

    const matches = skillRegistry.resolveByCapability('translation');
    expect(matches).toHaveLength(0);

    const ref = makeMarketplaceSkillRef({
      name: 'translate-skill',
      description: 'Translation capability',
    });

    const deps: MarketplaceServiceDeps = {
      remoteAdapter: createStubRemoteAdapter({
        searchResults: {
          query: 'translation',
          results: [ref],
          totalCount: 1,
          page: 1,
          pageSize: 10,
        },
      }),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),
      draftRepo: createInMemorySkillDraftRepo(),
      skillRegistry,
      toolRegistry: createToolRegistry(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
    const result = await handler.handleMarketplaceSearch({
      type: 'marketplace_search',
      query: 'translation',
      filters: null,
    });

    expect(result.resultCount).toBe(1);
    expect(result.results[0].name).toBe('translate-skill');
  });

  it('generates local skill only when marketplace returns no results', async () => {
    const skillRegistry = createSkillRegistry();

    const matches = skillRegistry.resolveByCapability('quantum-compute');
    expect(matches).toHaveLength(0);

    const deps: MarketplaceServiceDeps = {
      remoteAdapter: createStubRemoteAdapter({
        searchResults: {
          query: 'quantum-compute',
          results: [],
          totalCount: 0,
          page: 1,
          pageSize: 10,
        },
      }),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),
      draftRepo: createInMemorySkillDraftRepo(),
      skillRegistry,
      toolRegistry: createToolRegistry(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
    const searchResult = await handler.handleMarketplaceSearch({
      type: 'marketplace_search',
      query: 'quantum-compute',
      filters: null,
    });

    expect(searchResult.resultCount).toBe(0);
    // At this point the runtime would issue skill_generate_local since no marketplace results
  });

  it('marketplace unavailability does not block generation fallback', async () => {
    const skillRegistry = createSkillRegistry();

    const deps: MarketplaceServiceDeps = {
      remoteAdapter: createStubRemoteAdapter({
        searchError: new Error('Marketplace unreachable'),
      }),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),
      draftRepo: createInMemorySkillDraftRepo(),
      skillRegistry,
      toolRegistry: createToolRegistry(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
    const searchResult = await handler.handleMarketplaceSearch({
      type: 'marketplace_search',
      query: 'anything',
      filters: null,
    });

    // Graceful degradation: returns empty, allowing runtime to fall through to generate
    expect(searchResult.resultCount).toBe(0);
    expect(searchResult.results).toHaveLength(0);
  });

  it('installs marketplace skill and it becomes available in registry', async () => {
    const skillRegistry = createSkillRegistry();
    const ref = makeMarketplaceSkillRef({
      marketplaceId: 'mp-reuse-001',
      name: 'installed-via-marketplace',
    });
    const details = makeMarketplaceSkillDetails({ ref, latestVersion: '1.0.0' });
    const exportPkg = makeSkillExportPackage({ name: ref.name, version: '1.0.0' });

    const deps: MarketplaceServiceDeps = {
      remoteAdapter: createStubRemoteAdapter({
        skillDetails: details,
        skillPackage: exportPkg,
      }),
      installedSkillRepo: createInMemoryInstalledSkillRepo(),
      updateRecordRepo: createInMemorySkillUpdateRecordRepo(),
      cachedMetaRepo: createInMemoryMarketplaceCachedMetaRepo(),
      packageRepo: createInMemorySkillPackageRepo(),
      draftRepo: createInMemorySkillDraftRepo(),
      skillRegistry,
      toolRegistry: createToolRegistry(),
      idGen: mockIdGen,
      tsGen: mockTsGen,
    };

    const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
    const installResult = await handler.handleSkillInstall({
      type: 'skill_install',
      marketplaceSkillId: 'mp-reuse-001',
    });

    // After install, skill is in the registry and can be reused
    const resolved = skillRegistry.resolve(installResult.skillId);
    expect(resolved).toBeDefined();
    expect(resolved!.package.name).toBe('installed-via-marketplace');
    expect(resolved!.package.sourceType).toBe('marketplace');
  });
});
