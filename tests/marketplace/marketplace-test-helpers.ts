import type {
  UUIDv7,
  IsoDateString,
  MarketplaceSkillRef,
  MarketplaceTrustReport,
  MarketplaceCompatibilityReport,
  MarketplacePublisher,
  MarketplaceSearchResult,
  InstalledSkillRecord,
  SkillUpdateRecord,
  SkillManifest,
  SkillExportPackage,
  SkillDistributionMeta,
  CompatibilityStatus,
  SecurityStatus,
} from '@/types';
import type {
  MarketplaceRemoteAdapter,
  MarketplaceSkillDetails,
  MarketplaceSearchFilters,
} from '@/lib/marketplace/marketplace-remote-adapter';
import type {
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
} from '@/lib/db/repositories/interfaces';
import { makeSkillManifest } from '../skills/skill-test-helpers';

let idCounter = 0;

export function makeMarketplaceId(): string {
  return `mp-skill-${String(++idCounter).padStart(6, '0')}`;
}

export function makeId(): UUIDv7 {
  return `01942e8f-a000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function resetMarketplaceIdCounter(): void {
  idCounter = 0;
}

export const mpTs = '2025-07-01T12:00:00.000Z' as IsoDateString;
export const mpTs2 = '2025-07-02T12:00:00.000Z' as IsoDateString;

export function makeMarketplaceSkillRef(
  overrides: Partial<MarketplaceSkillRef> = {},
): MarketplaceSkillRef {
  return {
    marketplaceId: makeMarketplaceId(),
    name: 'marketplace-skill',
    description: 'A marketplace skill',
    version: '1.0.0',
    author: 'publisher-user',
    ...overrides,
  };
}

export function makeMarketplacePublisher(
  overrides: Partial<MarketplacePublisher> = {},
): MarketplacePublisher {
  return {
    id: makeId(),
    name: 'Test Publisher',
    verified: true,
    skillCount: 5,
    ...overrides,
  };
}

export function makeMarketplaceTrustReport(
  overrides: Partial<MarketplaceTrustReport> = {},
): MarketplaceTrustReport {
  return {
    skillId: makeMarketplaceId(),
    verified: true,
    installCount: 100,
    rating: 4.5,
    ratingCount: 20,
    lastAuditedAt: mpTs,
    securityStatus: 'audited' as SecurityStatus,
    ...overrides,
  };
}

export function makeMarketplaceCompatibilityReport(
  overrides: Partial<MarketplaceCompatibilityReport> = {},
): MarketplaceCompatibilityReport {
  return {
    skillId: makeMarketplaceId(),
    status: 'compatible' as CompatibilityStatus,
    warnings: [],
    blockers: [],
    ...overrides,
  };
}

export function makeInstalledSkillRecord(
  overrides: Partial<InstalledSkillRecord> = {},
): InstalledSkillRecord {
  return {
    skillId: makeId(),
    marketplaceId: makeMarketplaceId(),
    installedVersion: '1.0.0',
    latestVersion: '1.0.0',
    installedAt: mpTs,
    lastCheckedAt: mpTs,
    ...overrides,
  };
}

export function makeSkillUpdateRecord(
  overrides: Partial<SkillUpdateRecord> = {},
): SkillUpdateRecord {
  return {
    id: makeId(),
    skillId: makeId(),
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    changesDescription: 'Bug fixes',
    updatedAt: mpTs,
    ...overrides,
  };
}

export function makeMarketplaceSkillDetails(
  overrides: Partial<MarketplaceSkillDetails> = {},
): MarketplaceSkillDetails {
  const ref = overrides.ref ?? makeMarketplaceSkillRef();
  return {
    ref,
    trust: makeMarketplaceTrustReport({ skillId: ref.marketplaceId }),
    publisher: makeMarketplacePublisher(),
    manifest: makeSkillManifest(),
    requiredBindings: [],
    latestVersion: ref.version,
    ...overrides,
  };
}

export function makeSkillExportPackage(
  overrides: Partial<SkillExportPackage> = {},
): SkillExportPackage {
  const distributionMeta: SkillDistributionMeta = {
    exportedAt: mpTs,
    exportedBy: 'publisher-user',
    checksum: 'abc12345',
    formatVersion: '1.0',
  };

  return {
    formatVersion: '1.0',
    name: 'marketplace-skill',
    description: 'A marketplace skill',
    version: '1.0.0',
    author: 'publisher-user',
    manifest: makeSkillManifest(),
    steps: [{ type: 'return', value: 'done' }],
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    distributionMeta,
    ...overrides,
  };
}

export interface StubRemoteAdapterConfig {
  searchResults?: MarketplaceSearchResult;
  skillDetails?: MarketplaceSkillDetails;
  skillPackage?: SkillExportPackage;
  latestVersion?: string;
  publishResult?: { payload: Record<string, unknown>; valid: boolean; errors: string[] };
  searchError?: Error;
  detailsError?: Error;
  fetchError?: Error;
  latestVersionError?: Error;
}

export function createStubRemoteAdapter(
  config: StubRemoteAdapterConfig = {},
): MarketplaceRemoteAdapter {
  return {
    async search(
      query: string,
      _filters: MarketplaceSearchFilters | null,
      page: number,
      pageSize: number,
    ): Promise<MarketplaceSearchResult> {
      if (config.searchError) throw config.searchError;
      return (
        config.searchResults ?? {
          query,
          results: [],
          totalCount: 0,
          page,
          pageSize,
        }
      );
    },

    async getSkillDetails(marketplaceId: string): Promise<MarketplaceSkillDetails> {
      if (config.detailsError) throw config.detailsError;
      if (!config.skillDetails) {
        throw new Error(`Skill not found: ${marketplaceId}`);
      }
      return config.skillDetails;
    },

    async fetchSkillPackage(
      _marketplaceId: string,
      _version: string,
    ): Promise<SkillExportPackage> {
      if (config.fetchError) throw config.fetchError;
      if (!config.skillPackage) {
        throw new Error('Package not available');
      }
      return config.skillPackage;
    },

    async getLatestVersion(_marketplaceId: string): Promise<string> {
      if (config.latestVersionError) throw config.latestVersionError;
      return config.latestVersion ?? '1.0.0';
    },

    async preparePublishPayload(
      _pkg: SkillExportPackage,
    ): Promise<{ payload: Record<string, unknown>; valid: boolean; errors: string[] }> {
      return (
        config.publishResult ?? {
          payload: {},
          valid: true,
          errors: [],
        }
      );
    },
  };
}

export function createInMemoryInstalledSkillRepo(): InstalledSkillRepository {
  const store = new Map<string, InstalledSkillRecord>();

  return {
    async get(id: string) {
      return store.get(id);
    },
    async getAll() {
      return [...store.values()];
    },
    async put(entity: InstalledSkillRecord) {
      store.set(entity.skillId, entity);
      return entity.skillId;
    },
    async bulkPut(entities: InstalledSkillRecord[]) {
      return entities.map((e) => {
        store.set(e.skillId, e);
        return e.skillId;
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
    async getByMarketplaceId(id: string) {
      return [...store.values()].find((r) => r.marketplaceId === id);
    },
  };
}

export function createInMemorySkillUpdateRecordRepo(): SkillUpdateRecordRepository {
  const store = new Map<string, SkillUpdateRecord>();

  return {
    async get(id: string) {
      return store.get(id);
    },
    async getAll() {
      return [...store.values()];
    },
    async put(entity: SkillUpdateRecord) {
      store.set(entity.id, entity);
      return entity.id;
    },
    async bulkPut(entities: SkillUpdateRecord[]) {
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
    async getBySkillId(skillId: UUIDv7) {
      return [...store.values()].filter((r) => r.skillId === skillId);
    },
  };
}

export function createInMemoryMarketplaceCachedMetaRepo(): MarketplaceCachedMetaRepository {
  const store = new Map<string, MarketplaceSkillRef>();

  return {
    async get(id: string) {
      return store.get(id);
    },
    async getAll() {
      return [...store.values()];
    },
    async put(entity: MarketplaceSkillRef) {
      store.set(entity.marketplaceId, entity);
      return entity.marketplaceId;
    },
    async bulkPut(entities: MarketplaceSkillRef[]) {
      return entities.map((e) => {
        store.set(e.marketplaceId, e);
        return e.marketplaceId;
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
  };
}

export function createInMemorySkillPackageRepo() {
  const store = new Map<string, import('@/types').SkillPackage>();

  return {
    async get(id: string) {
      return store.get(id);
    },
    async getAll() {
      return [...store.values()];
    },
    async put(entity: import('@/types').SkillPackage) {
      store.set(entity.id, entity);
      return entity.id;
    },
    async bulkPut(entities: import('@/types').SkillPackage[]) {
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
    async getByLifecycleState(state: import('@/types').SkillLifecycleState) {
      return [...store.values()].filter((p) => p.lifecycleState === state);
    },
    async getBySourceType(type: import('@/types').SkillSourceType) {
      return [...store.values()].filter((p) => p.sourceType === type);
    },
  };
}

export function createInMemorySkillDraftRepo() {
  const store = new Map<string, import('@/types').SkillDraft>();

  return {
    async get(id: string) {
      return store.get(id);
    },
    async getAll() {
      return [...store.values()];
    },
    async put(entity: import('@/types').SkillDraft) {
      store.set(entity.id, entity);
      return entity.id;
    },
    async bulkPut(entities: import('@/types').SkillDraft[]) {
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
    async getBySourceType(type: import('@/types').SkillSourceType) {
      return [...store.values()].filter((d) => d.sourceType === type);
    },
    async getByAuthorshipOrigin(origin: 'user' | 'agent') {
      return [...store.values()].filter((d) => d.authorship.origin === origin);
    },
  };
}
