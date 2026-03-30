import type { IsoDateString } from './common';
import type { CompatibilityStatus, SecurityStatus } from './marketplace';
import type { SkillManifest } from './skill-manifest';

export type RepositorySourceKind = 'official' | 'custom';
export type RepositoryTrustMode = 'full' | 'verified_only' | 'manual_review';

export interface MarketplaceRepositorySource {
  readonly id: string;
  label: string;
  kind: RepositorySourceKind;
  remoteUrl: string;
  enabled: boolean;
  priority: number;
  trustMode: RepositoryTrustMode;
  isOfficial: boolean;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export type OfficialMarketplaceRepositorySource = MarketplaceRepositorySource & {
  isOfficial: true;
  kind: 'official';
};

export type CustomMarketplaceRepositorySource = MarketplaceRepositorySource & {
  isOfficial: false;
  kind: 'custom';
};

export interface MarketplaceRepositoryRegistry {
  readonly sources: ReadonlyArray<MarketplaceRepositorySource>;
  getById(id: string): MarketplaceRepositorySource | undefined;
  getByUrl(url: string): MarketplaceRepositorySource | undefined;
  getEnabled(): MarketplaceRepositorySource[];
  getOfficial(): OfficialMarketplaceRepositorySource | undefined;
}

export interface MarketplaceRepositorySkillRef {
  readonly sourceRepositoryId: string;
  sourceRepositoryLabel: string;
  sourceRepositoryUrl: string;
  skillSlug: string;
  folderPath: string;
  version: string;
  title: string;
  shortDescription: string;
  tags: string[];
  publisher: { name: string; url?: string };
  trust: {
    isOfficial: boolean;
    securityStatus: SecurityStatus;
    repositoryStars: number | null;
    lastCommitAt: IsoDateString | null;
  };
  compatibility: { status: CompatibilityStatus; warnings: string[] } | null;
  manifestResolved: boolean;
  moduleSourceResolved: boolean;
}

export interface MarketplaceRepositoryIndex {
  readonly sourceId: string;
  readonly sourceLabel: string;
  readonly sourceUrl: string;
  skills: MarketplaceRepositorySkillRef[];
  fetchedAt: IsoDateString;
}

export interface RepositoryTrustReport {
  readonly skillId: string;
  repositoryStars: number | null;
  lastCommitAt: IsoDateString | null;
  isOfficial: boolean;
  securityStatus: SecurityStatus;
}

export interface RepositorySkillEntry {
  name: string;
  description: string;
  version: string;
  author: string;
  folderPath: string;
  tags: string[];
  compatibilityRequirements?: string[];
  supportedPlatforms?: string[];
  bridgeRequirement?: string;
}

export interface RepositorySkillArtifacts {
  manifest: SkillManifest;
  moduleSource: string;
  docs: string | null;
  configSchema: Record<string, unknown> | null;
  version: string;
  author: string;
  name: string;
  description: string;
}

export interface RepositoryMetadata {
  stars: number | null;
  lastCommitAt: IsoDateString | null;
}
