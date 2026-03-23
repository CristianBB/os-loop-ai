import type { IsoDateString, UUIDv7 } from './common';
import type { MarketplaceRepositorySkillRef } from './marketplace-repository';

export type CompatibilityStatus = 'compatible' | 'partially_compatible' | 'incompatible';
export type SecurityStatus = 'unaudited' | 'audited' | 'flagged';

export type MarketplaceSearchSourceStatusKind = 'success' | 'error' | 'disabled';

export interface MarketplaceSearchSourceStatus {
  sourceId: string;
  sourceLabel: string;
  status: MarketplaceSearchSourceStatusKind;
  resultCount: number;
  errorMessage?: string;
}

export interface MarketplaceSearchResult {
  query: string;
  results: MarketplaceRepositorySkillRef[];
  totalCount: number;
  page: number;
  pageSize: number;
  sourcesSummary: MarketplaceSearchSourceStatus[];
}

export interface MarketplaceCompatibilityReport {
  readonly skillId: string;
  status: CompatibilityStatus;
  warnings: string[];
  blockers: string[];
}

export interface MarketplaceTrustReport {
  readonly skillId: string;
  verified: boolean;
  lastAuditedAt: IsoDateString | null;
  securityStatus: SecurityStatus;
  repositoryStars: number | null;
  lastCommitAt: IsoDateString | null;
  isOfficial: boolean;
}

export interface MarketplaceInstallPlan {
  sourceRepositoryId: string;
  skillRef: MarketplaceRepositorySkillRef;
  compatibilityReport: MarketplaceCompatibilityReport;
  trustReport: MarketplaceTrustReport;
  requiredBindings: string[];
  requiredPermissions: string[];
  requiresConfiguration: boolean;
  estimatedSize: number | null;
}

export interface MarketplaceInstallApproval {
  approved: boolean;
  acknowledgedPermissions: string[];
  acknowledgedBindings: string[];
  configurationAccepted: boolean;
}

export interface InstalledSkillRecord {
  readonly skillId: UUIDv7;
  readonly sourceRepositoryId: string;
  sourceRepositoryUrl: string;
  skillSlug: string;
  installedVersion: string;
  latestVersion: string | null;
  installedAt: IsoDateString;
  lastCheckedAt: IsoDateString;
}

export interface SkillUpdateRecord {
  readonly id: UUIDv7;
  readonly skillId: UUIDv7;
  sourceRepositoryId: string;
  sourceRepositoryUrl: string;
  fromVersion: string;
  toVersion: string;
  changesDescription: string;
  updatedAt: IsoDateString;
}

export interface MarketplacePublicationPayload {
  slug: string;
  version: string;
  manifest: Record<string, unknown>;
  executionDefinition: Record<string, unknown>;
  docs: string | null;
  configSchema: Record<string, unknown> | null;
  author: string;
  description: string;
}
