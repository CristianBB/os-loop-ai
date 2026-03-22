import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, MarketplaceSearchDecision, SkillInstallDecision } from '@/types';
import { createMarketplaceDecisionHandler } from '@/lib/marketplace/marketplace-decision-handler';
import type { MarketplaceServiceDeps } from '@/lib/marketplace/marketplace-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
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
  `01942e8f-c000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-07-20T12:00:00.000Z' as IsoDateString;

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

describe('marketplace decision handler', () => {
  describe('handleMarketplaceSearch', () => {
    it('calls marketplace service search and returns MarketplaceSearchResultEntry', async () => {
      const ref = makeMarketplaceSkillRef({ name: 'email-skill' });
      const deps = createDeps({
        remoteAdapter: createStubRemoteAdapter({
          searchResults: {
            query: 'email',
            results: [ref],
            totalCount: 1,
            page: 1,
            pageSize: 10,
          },
        }),
      });

      const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
      const decision: MarketplaceSearchDecision = {
        type: 'marketplace_search',
        query: 'email',
        filters: null,
      };

      const result = await handler.handleMarketplaceSearch(decision);

      expect(result.type).toBe('marketplace_search');
      expect(result.resultCount).toBe(1);
      expect(result.results).toHaveLength(1);
      expect(result.results[0].name).toBe('email-skill');
    });

    it('maps results to { id, name, description } format', async () => {
      const ref = makeMarketplaceSkillRef({
        marketplaceId: 'mp-handler-001',
        name: 'calc-skill',
        description: 'Calculator skill',
      });
      const deps = createDeps({
        remoteAdapter: createStubRemoteAdapter({
          searchResults: {
            query: 'calc',
            results: [ref],
            totalCount: 1,
            page: 1,
            pageSize: 10,
          },
        }),
      });

      const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
      const result = await handler.handleMarketplaceSearch({
        type: 'marketplace_search',
        query: 'calc',
        filters: null,
      });

      expect(result.results[0]).toEqual({
        id: 'mp-handler-001',
        name: 'calc-skill',
        description: 'Calculator skill',
      });
    });

    it('returns empty results on service error', async () => {
      const deps = createDeps({
        remoteAdapter: createStubRemoteAdapter({
          searchError: new Error('Service down'),
        }),
      });

      const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
      const result = await handler.handleMarketplaceSearch({
        type: 'marketplace_search',
        query: 'anything',
        filters: null,
      });

      expect(result.resultCount).toBe(0);
      expect(result.results).toHaveLength(0);
    });
  });

  describe('handleSkillInstall', () => {
    it('calls marketplace service installSkill and returns SkillInstallResult', async () => {
      const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-handler-install-001' });
      const details = makeMarketplaceSkillDetails({ ref, latestVersion: '1.0.0' });
      const exportPkg = makeSkillExportPackage({ name: ref.name, version: '1.0.0' });

      const deps = createDeps({
        remoteAdapter: createStubRemoteAdapter({
          skillDetails: details,
          skillPackage: exportPkg,
        }),
      });

      const handler = createMarketplaceDecisionHandler({ marketplaceServiceDeps: deps });
      const decision: SkillInstallDecision = {
        type: 'skill_install',
        marketplaceSkillId: 'mp-handler-install-001',
      };

      const result = await handler.handleSkillInstall(decision);

      expect(result.type).toBe('skill_install');
      expect(result.version).toBe('1.0.0');
      expect(result.skillId).toBeDefined();
    });
  });
});
