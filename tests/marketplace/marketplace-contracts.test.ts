import { describe, it, expect } from 'vitest';
import type {
  MarketplaceRepositorySource,
  OfficialMarketplaceRepositorySource,
  CustomMarketplaceRepositorySource,
  MarketplaceRepositorySkillRef,
  MarketplaceRepositoryIndex,
  MarketplaceSearchResult,
  MarketplaceSearchSourceStatus,
  MarketplaceSearchSourceStatusKind,
  MarketplaceTrustReport,
  MarketplaceInstallPlan,
  InstalledSkillRecord,
  SkillUpdateRecord,
  MarketplacePublicationPayload,
  MarketplaceRepositoryRegistry,
  IsoDateString,
  UUIDv7,
  TrustMetadata,
  CompatibilityStatus,
  SecurityStatus,
} from '@/types';
import type { RepositorySkillArtifacts, RepositorySkillEntry } from '@/types/marketplace-repository';

const ts = '2025-07-01T12:00:00.000Z' as IsoDateString;
const id = '01942e8f-a000-7000-8000-000000000001' as UUIDv7;

describe('Marketplace type contracts', () => {
  describe('MarketplaceRepositorySource', () => {
    it('has all required fields', () => {
      const source: MarketplaceRepositorySource = {
        id: 'src-001',
        label: 'Official Repo',
        kind: 'official',
        remoteUrl: 'https://repo.example.com',
        enabled: true,
        priority: 1,
        trustMode: 'full',
        isOfficial: true,
        createdAt: ts,
        updatedAt: ts,
      };

      expect(source.id).toBe('src-001');
      expect(source.label).toBe('Official Repo');
      expect(source.kind).toBe('official');
      expect(source.remoteUrl).toBe('https://repo.example.com');
      expect(source.enabled).toBe(true);
      expect(source.priority).toBe(1);
      expect(source.trustMode).toBe('full');
      expect(source.isOfficial).toBe(true);
      expect(source.createdAt).toBe(ts);
      expect(source.updatedAt).toBe(ts);
    });

    it('supports all trustMode values', () => {
      const modes: Array<MarketplaceRepositorySource['trustMode']> = [
        'full',
        'verified_only',
        'manual_review',
      ];
      expect(modes).toHaveLength(3);
    });

    it('supports all kind values', () => {
      const kinds: Array<MarketplaceRepositorySource['kind']> = ['official', 'custom'];
      expect(kinds).toHaveLength(2);
    });
  });

  describe('OfficialMarketplaceRepositorySource', () => {
    it('narrows isOfficial to true and kind to official', () => {
      const source: OfficialMarketplaceRepositorySource = {
        id: 'src-official',
        label: 'Official',
        kind: 'official',
        remoteUrl: 'https://official.example.com',
        enabled: true,
        priority: 0,
        trustMode: 'full',
        isOfficial: true,
        createdAt: ts,
        updatedAt: ts,
      };

      expect(source.isOfficial).toBe(true);
      expect(source.kind).toBe('official');
    });
  });

  describe('CustomMarketplaceRepositorySource', () => {
    it('narrows isOfficial to false and kind to custom', () => {
      const source: CustomMarketplaceRepositorySource = {
        id: 'src-custom',
        label: 'Custom',
        kind: 'custom',
        remoteUrl: 'https://custom.example.com',
        enabled: true,
        priority: 10,
        trustMode: 'manual_review',
        isOfficial: false,
        createdAt: ts,
        updatedAt: ts,
      };

      expect(source.isOfficial).toBe(false);
      expect(source.kind).toBe('custom');
    });
  });

  describe('MarketplaceRepositorySkillRef', () => {
    it('has all required fields', () => {
      const ref: MarketplaceRepositorySkillRef = {
        sourceRepositoryId: 'src-001',
        sourceRepositoryLabel: 'Official Repo',
        sourceRepositoryUrl: 'https://repo.example.com',
        skillSlug: 'test-skill',
        folderPath: 'skills/test-skill',
        version: '1.0.0',
        title: 'Test Skill',
        shortDescription: 'A test skill',
        tags: ['test', 'example'],
        publisher: { name: 'Publisher', url: 'https://publisher.com' },
        trust: {
          isOfficial: true,
          securityStatus: 'audited' as SecurityStatus,
          repositoryStars: 100,
          lastCommitAt: ts,
        },
        compatibility: {
          status: 'compatible' as CompatibilityStatus,
          warnings: [],
        },
        manifestResolved: true,
        moduleSourceResolved: false,
      };

      expect(ref.sourceRepositoryId).toBe('src-001');
      expect(ref.sourceRepositoryLabel).toBe('Official Repo');
      expect(ref.sourceRepositoryUrl).toBe('https://repo.example.com');
      expect(ref.skillSlug).toBe('test-skill');
      expect(ref.folderPath).toBe('skills/test-skill');
      expect(ref.version).toBe('1.0.0');
      expect(ref.title).toBe('Test Skill');
      expect(ref.shortDescription).toBe('A test skill');
      expect(ref.tags).toEqual(['test', 'example']);
      expect(ref.publisher.name).toBe('Publisher');
      expect(ref.publisher.url).toBe('https://publisher.com');
      expect(ref.trust.isOfficial).toBe(true);
      expect(ref.trust.securityStatus).toBe('audited');
      expect(ref.trust.repositoryStars).toBe(100);
      expect(ref.trust.lastCommitAt).toBe(ts);
      expect(ref.compatibility).not.toBeNull();
      expect(ref.compatibility!.status).toBe('compatible');
      expect(ref.compatibility!.warnings).toEqual([]);
      expect(ref.manifestResolved).toBe(true);
      expect(ref.moduleSourceResolved).toBe(false);
    });

    it('allows null compatibility', () => {
      const ref: MarketplaceRepositorySkillRef = {
        sourceRepositoryId: 'src-001',
        sourceRepositoryLabel: 'Repo',
        sourceRepositoryUrl: 'https://repo.example.com',
        skillSlug: 'test-skill',
        folderPath: 'skills/test-skill',
        version: '1.0.0',
        title: 'Test',
        shortDescription: 'desc',
        tags: [],
        publisher: { name: 'Pub' },
        trust: {
          isOfficial: false,
          securityStatus: 'unaudited' as SecurityStatus,
          repositoryStars: null,
          lastCommitAt: null,
        },
        compatibility: null,
        manifestResolved: false,
        moduleSourceResolved: false,
      };

      expect(ref.compatibility).toBeNull();
      expect(ref.publisher.url).toBeUndefined();
      expect(ref.trust.repositoryStars).toBeNull();
      expect(ref.trust.lastCommitAt).toBeNull();
    });
  });

  describe('MarketplaceRepositoryIndex', () => {
    it('has all required fields', () => {
      const index: MarketplaceRepositoryIndex = {
        sourceId: 'src-001',
        sourceLabel: 'Repo',
        sourceUrl: 'https://repo.example.com',
        skills: [],
        fetchedAt: ts,
      };

      expect(index.sourceId).toBe('src-001');
      expect(index.sourceLabel).toBe('Repo');
      expect(index.sourceUrl).toBe('https://repo.example.com');
      expect(index.skills).toEqual([]);
      expect(index.fetchedAt).toBe(ts);
    });
  });

  describe('MarketplaceSearchResult', () => {
    it('has all required fields including sourcesSummary', () => {
      const result: MarketplaceSearchResult = {
        query: 'test',
        results: [],
        totalCount: 0,
        page: 1,
        pageSize: 10,
        sourcesSummary: [],
      };

      expect(result.query).toBe('test');
      expect(result.results).toEqual([]);
      expect(result.totalCount).toBe(0);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(10);
      expect(result.sourcesSummary).toEqual([]);
    });

    it('sourcesSummary contains per-source status entries', () => {
      const result: MarketplaceSearchResult = {
        query: 'test',
        results: [],
        totalCount: 5,
        page: 1,
        pageSize: 10,
        sourcesSummary: [
          { sourceId: 'official', sourceLabel: 'Official', status: 'success', resultCount: 3 },
          { sourceId: 'custom-1', sourceLabel: 'Custom', status: 'error', resultCount: 0, errorMessage: 'Network error' },
          { sourceId: 'custom-2', sourceLabel: 'Disabled', status: 'disabled', resultCount: 0 },
        ],
      };

      expect(result.sourcesSummary).toHaveLength(3);
      expect(result.sourcesSummary[0].status).toBe('success');
      expect(result.sourcesSummary[1].status).toBe('error');
      expect(result.sourcesSummary[1].errorMessage).toBe('Network error');
      expect(result.sourcesSummary[2].status).toBe('disabled');
    });
  });

  describe('MarketplaceSearchSourceStatus', () => {
    it('has expected shape and status literals', () => {
      const statuses: MarketplaceSearchSourceStatusKind[] = ['success', 'error', 'disabled'];
      expect(statuses).toHaveLength(3);

      const entry: MarketplaceSearchSourceStatus = {
        sourceId: 'src-001',
        sourceLabel: 'Official',
        status: 'success',
        resultCount: 5,
      };

      expect(entry.sourceId).toBe('src-001');
      expect(entry.sourceLabel).toBe('Official');
      expect(entry.status).toBe('success');
      expect(entry.resultCount).toBe(5);
      expect(entry.errorMessage).toBeUndefined();
    });

    it('supports optional errorMessage for error status', () => {
      const entry: MarketplaceSearchSourceStatus = {
        sourceId: 'src-002',
        sourceLabel: 'Custom',
        status: 'error',
        resultCount: 0,
        errorMessage: 'Connection timeout',
      };

      expect(entry.errorMessage).toBe('Connection timeout');
    });
  });

  describe('RepositorySkillEntry', () => {
    it('accepts optional compatibilityRequirements', () => {
      const withReqs: RepositorySkillEntry = {
        name: 'test-skill',
        description: 'A skill',
        version: '1.0.0',
        author: 'author',
        folderPath: 'skills/test-skill',
        tags: ['test'],
        compatibilityRequirements: ['fetch', 'websocket'],
      };

      expect(withReqs.compatibilityRequirements).toEqual(['fetch', 'websocket']);

      const withoutReqs: RepositorySkillEntry = {
        name: 'test-skill',
        description: 'A skill',
        version: '1.0.0',
        author: 'author',
        folderPath: 'skills/test-skill',
        tags: ['test'],
      };

      expect(withoutReqs.compatibilityRequirements).toBeUndefined();
    });
  });

  describe('MarketplaceTrustReport', () => {
    it('has correct fields without installCount, rating, or ratingCount', () => {
      const report: MarketplaceTrustReport = {
        skillId: 'skill-001',
        verified: true,
        lastAuditedAt: ts,
        securityStatus: 'audited' as SecurityStatus,
        repositoryStars: 50,
        lastCommitAt: ts,
        isOfficial: true,
      };

      expect(report.skillId).toBe('skill-001');
      expect(report.verified).toBe(true);
      expect(report.lastAuditedAt).toBe(ts);
      expect(report.securityStatus).toBe('audited');
      expect(report.repositoryStars).toBe(50);
      expect(report.lastCommitAt).toBe(ts);
      expect(report.isOfficial).toBe(true);

      // Verify old fields do NOT exist
      expect('installCount' in report).toBe(false);
      expect('rating' in report).toBe(false);
      expect('ratingCount' in report).toBe(false);
    });
  });

  describe('MarketplaceInstallPlan', () => {
    it('has all required fields including sourceRepositoryId and skillRef', () => {
      const skillRef: MarketplaceRepositorySkillRef = {
        sourceRepositoryId: 'src-001',
        sourceRepositoryLabel: 'Repo',
        sourceRepositoryUrl: 'https://repo.example.com',
        skillSlug: 'test-skill',
        folderPath: 'skills/test-skill',
        version: '1.0.0',
        title: 'Test',
        shortDescription: 'desc',
        tags: [],
        publisher: { name: 'Pub' },
        trust: {
          isOfficial: false,
          securityStatus: 'unaudited' as SecurityStatus,
          repositoryStars: null,
          lastCommitAt: null,
        },
        compatibility: null,
        manifestResolved: true,
        moduleSourceResolved: true,
      };

      const plan: MarketplaceInstallPlan = {
        sourceRepositoryId: 'src-001',
        skillRef,
        compatibilityReport: {
          skillId: 'skill-001',
          status: 'compatible' as CompatibilityStatus,
          warnings: [],
          blockers: [],
        },
        trustReport: {
          skillId: 'skill-001',
          verified: true,
          lastAuditedAt: ts,
          securityStatus: 'audited' as SecurityStatus,
          repositoryStars: 10,
          lastCommitAt: ts,
          isOfficial: false,
        },
        requiredBindings: ['api-key'],
        requiredPermissions: ['network'],
        requiresConfiguration: true,
        estimatedSize: 1024,
      };

      expect(plan.sourceRepositoryId).toBe('src-001');
      expect(plan.skillRef).toBe(skillRef);
      expect(plan.compatibilityReport.status).toBe('compatible');
      expect(plan.trustReport.verified).toBe(true);
      expect(plan.requiredBindings).toEqual(['api-key']);
      expect(plan.requiredPermissions).toEqual(['network']);
      expect(plan.requiresConfiguration).toBe(true);
      expect(plan.estimatedSize).toBe(1024);
    });
  });

  describe('InstalledSkillRecord', () => {
    it('has correct fields without marketplaceId', () => {
      const record: InstalledSkillRecord = {
        skillId: id,
        sourceRepositoryId: 'src-001',
        sourceRepositoryUrl: 'https://repo.example.com',
        skillSlug: 'test-skill',
        installedVersion: '1.0.0',
        latestVersion: '1.1.0',
        installedAt: ts,
        lastCheckedAt: ts,
      };

      expect(record.skillId).toBe(id);
      expect(record.sourceRepositoryId).toBe('src-001');
      expect(record.sourceRepositoryUrl).toBe('https://repo.example.com');
      expect(record.skillSlug).toBe('test-skill');
      expect(record.installedVersion).toBe('1.0.0');
      expect(record.latestVersion).toBe('1.1.0');
      expect(record.installedAt).toBe(ts);
      expect(record.lastCheckedAt).toBe(ts);

      // Verify old field does NOT exist
      expect('marketplaceId' in record).toBe(false);
    });
  });

  describe('SkillUpdateRecord', () => {
    it('has correct fields including sourceRepositoryId and sourceRepositoryUrl', () => {
      const record: SkillUpdateRecord = {
        id,
        skillId: id,
        sourceRepositoryId: 'src-001',
        sourceRepositoryUrl: 'https://repo.example.com',
        fromVersion: '1.0.0',
        toVersion: '1.1.0',
        changesDescription: 'Bug fixes',
        updatedAt: ts,
      };

      expect(record.id).toBe(id);
      expect(record.skillId).toBe(id);
      expect(record.sourceRepositoryId).toBe('src-001');
      expect(record.sourceRepositoryUrl).toBe('https://repo.example.com');
      expect(record.fromVersion).toBe('1.0.0');
      expect(record.toVersion).toBe('1.1.0');
      expect(record.changesDescription).toBe('Bug fixes');
      expect(record.updatedAt).toBe(ts);
    });
  });

  describe('MarketplacePublicationPayload', () => {
    it('has all required fields including executionDefinition', () => {
      const payload: MarketplacePublicationPayload = {
        slug: 'test-skill',
        version: '1.0.0',
        manifest: { capabilities: [] },
        executionDefinition: { moduleSource: 'export async function execute(args, host) { return {}; }' },
        docs: 'Some docs',
        configSchema: null,
        author: 'test-author',
        description: 'A test skill',
      };

      expect(payload.slug).toBe('test-skill');
      expect(payload.version).toBe('1.0.0');
      expect(payload.manifest).toEqual({ capabilities: [] });
      expect(payload.executionDefinition).toEqual({ moduleSource: 'export async function execute(args, host) { return {}; }' });
      expect(payload.docs).toBe('Some docs');
      expect(payload.configSchema).toBeNull();
      expect(payload.author).toBe('test-author');
      expect(payload.description).toBe('A test skill');
    });
  });

  describe('TrustMetadata (from skill.ts)', () => {
    it('has correct fields without installCount, rating, or ratingCount', () => {
      const meta: TrustMetadata = {
        verified: true,
        lastAuditedAt: ts,
        securityStatus: 'audited',
        repositoryStars: 42,
        lastCommitAt: ts,
        isOfficial: false,
      };

      expect(meta.verified).toBe(true);
      expect(meta.lastAuditedAt).toBe(ts);
      expect(meta.securityStatus).toBe('audited');
      expect(meta.repositoryStars).toBe(42);
      expect(meta.lastCommitAt).toBe(ts);
      expect(meta.isOfficial).toBe(false);

      // Verify old fields do NOT exist
      expect('installCount' in meta).toBe(false);
      expect('rating' in meta).toBe(false);
      expect('ratingCount' in meta).toBe(false);
    });
  });

  describe('RepositorySkillArtifacts', () => {
    it('has moduleSource field', () => {
      const artifacts: RepositorySkillArtifacts = {
        manifest: {
          schemaVersion: '2.0' as const,
          capabilities: [],
          requiredBindings: [],
          permissions: [],
          inputSchema: {},
          outputSchema: {},
          compatibilityRequirements: [],
          oauth: [],
          llmUsage: [],
          wasm: [],
          views: [],
          tools: [],
          lifecycleHooks: [],
          sandbox: { isolation: 'standard' as const, maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
        },
        moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
        uiModuleSource: null,
        docs: null,
        configSchema: null,
        version: '1.0.0',
        author: 'test',
        name: 'test-skill',
        description: 'desc',
      };

      expect(artifacts.moduleSource).toContain('execute');
      expect('moduleSource' in artifacts).toBe(true);
    });
  });

  describe('MarketplaceRepositoryRegistry', () => {
    it('has sources array and lookup methods', () => {
      const officialSource: OfficialMarketplaceRepositorySource = {
        id: 'src-official',
        label: 'Official',
        kind: 'official',
        remoteUrl: 'https://official.example.com',
        enabled: true,
        priority: 0,
        trustMode: 'full',
        isOfficial: true,
        createdAt: ts,
        updatedAt: ts,
      };

      const customSource: CustomMarketplaceRepositorySource = {
        id: 'src-custom',
        label: 'Custom',
        kind: 'custom',
        remoteUrl: 'https://custom.example.com',
        enabled: false,
        priority: 10,
        trustMode: 'manual_review',
        isOfficial: false,
        createdAt: ts,
        updatedAt: ts,
      };

      const registry: MarketplaceRepositoryRegistry = {
        sources: [officialSource, customSource],
        getById(id: string) {
          return [officialSource, customSource].find((s) => s.id === id);
        },
        getByUrl(url: string) {
          return [officialSource, customSource].find((s) => s.remoteUrl === url);
        },
        getEnabled() {
          return [officialSource, customSource].filter((s) => s.enabled);
        },
        getOfficial() {
          return officialSource;
        },
      };

      expect(registry.sources).toHaveLength(2);
      expect(registry.getById('src-official')).toBe(officialSource);
      expect(registry.getById('nonexistent')).toBeUndefined();
      expect(registry.getByUrl('https://custom.example.com')).toBe(customSource);
      expect(registry.getEnabled()).toEqual([officialSource]);
      expect(registry.getOfficial()).toBe(officialSource);
    });
  });
});
