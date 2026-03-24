import type {
  UUIDv7,
  IsoDateString,
  MarketplaceRepositorySkillRef,
  MarketplaceTrustReport,
  MarketplaceCompatibilityReport,
  InstalledSkillRecord,
  SkillUpdateRecord,
  MarketplaceRepositorySource,
  SkillManifest,
  SkillExportPackage,
  SkillDistributionMeta,
  CompatibilityStatus,
  SecurityStatus,
  RepositorySourceKind,
} from '@/types';
import type {
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  SkillPackageRepository,
  SkillDraftRepository,
  RepositorySourceRepository,
} from '@/lib/db/repositories/interfaces';
import { makeSkillManifest } from '../skills/skill-test-helpers';

let idCounter = 0;

export function makeId(): UUIDv7 {
  return `01942e8f-a000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function resetMarketplaceIdCounter(): void {
  idCounter = 0;
}

export const mpTs = '2025-07-01T12:00:00.000Z' as IsoDateString;
export const mpTs2 = '2025-07-02T12:00:00.000Z' as IsoDateString;

export function makeRepositorySkillRef(
  overrides: Partial<MarketplaceRepositorySkillRef> = {},
): MarketplaceRepositorySkillRef {
  return {
    sourceRepositoryId: 'src-001',
    sourceRepositoryLabel: 'Official Repo',
    sourceRepositoryUrl: 'https://repo.example.com',
    skillSlug: 'test-skill',
    folderPath: 'skills/test-skill',
    version: '1.0.0',
    title: 'Test Skill',
    shortDescription: 'A marketplace test skill',
    tags: ['test'],
    publisher: { name: 'Test Publisher' },
    trust: {
      isOfficial: false,
      securityStatus: 'unaudited' as SecurityStatus,
      repositoryStars: null,
      lastCommitAt: null,
    },
    compatibility: {
      status: 'compatible' as CompatibilityStatus,
      warnings: [],
    },
    manifestResolved: true,
    moduleSourceResolved: false,
    ...overrides,
  };
}

export function makeMarketplaceTrustReport(
  overrides: Partial<MarketplaceTrustReport> = {},
): MarketplaceTrustReport {
  return {
    skillId: 'skill-001',
    verified: true,
    lastAuditedAt: mpTs,
    securityStatus: 'audited' as SecurityStatus,
    repositoryStars: 100,
    lastCommitAt: mpTs,
    isOfficial: false,
    ...overrides,
  };
}

export function makeMarketplaceCompatibilityReport(
  overrides: Partial<MarketplaceCompatibilityReport> = {},
): MarketplaceCompatibilityReport {
  return {
    skillId: 'skill-001',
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
    sourceRepositoryId: 'src-001',
    sourceRepositoryUrl: 'https://repo.example.com',
    skillSlug: 'test-skill',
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
    sourceRepositoryId: 'src-001',
    sourceRepositoryUrl: 'https://repo.example.com',
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    changesDescription: 'Bug fixes',
    updatedAt: mpTs,
    ...overrides,
  };
}

export function makeRepositorySource(
  overrides: Partial<MarketplaceRepositorySource> = {},
): MarketplaceRepositorySource {
  return {
    id: 'src-001',
    label: 'Test Repository',
    kind: 'custom' as RepositorySourceKind,
    remoteUrl: 'https://repo.example.com',
    enabled: true,
    priority: 10,
    trustMode: 'manual_review',
    isOfficial: false,
    createdAt: mpTs,
    updatedAt: mpTs,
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
    formatVersion: '2.0',
  };

  return {
    formatVersion: '2.0',
    name: 'marketplace-skill',
    description: 'A marketplace skill',
    version: '1.0.0',
    author: 'publisher-user',
    manifest: makeSkillManifest(),
    moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    distributionMeta,
    ...overrides,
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
    async getBySkillSlug(slug: string, sourceRepositoryId: string) {
      return [...store.values()].find(
        (r) => r.skillSlug === slug && r.sourceRepositoryId === sourceRepositoryId,
      );
    },
    async getBySourceRepositoryId(id: string) {
      return [...store.values()].filter((r) => r.sourceRepositoryId === id);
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
  const store = new Map<string, MarketplaceRepositorySkillRef>();

  function compositeKey(sourceRepositoryId: string, skillSlug: string): string {
    return `${sourceRepositoryId}::${skillSlug}`;
  }

  return {
    async get(id: string) {
      return store.get(id);
    },
    async getAll() {
      return [...store.values()];
    },
    async put(entity: MarketplaceRepositorySkillRef) {
      const key = compositeKey(entity.sourceRepositoryId, entity.skillSlug);
      store.set(key, entity);
      return key;
    },
    async bulkPut(entities: MarketplaceRepositorySkillRef[]) {
      return entities.map((e) => {
        const key = compositeKey(e.sourceRepositoryId, e.skillSlug);
        store.set(key, e);
        return key;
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

export function createInMemorySkillPackageRepo(): SkillPackageRepository {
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

export function createInMemorySkillDraftRepo(): SkillDraftRepository {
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

export function createInMemoryRepositorySourceRepo(): RepositorySourceRepository {
  const store = new Map<string, MarketplaceRepositorySource>();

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
