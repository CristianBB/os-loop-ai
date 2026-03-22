import type { IsoDateString, UUIDv7 } from './common';

export type CompatibilityStatus = 'compatible' | 'partially_compatible' | 'incompatible';
export type SecurityStatus = 'unaudited' | 'audited' | 'flagged';

export interface MarketplaceSkillRef {
  readonly marketplaceId: string;
  name: string;
  description: string;
  version: string;
  author: string;
}

export interface MarketplacePublisher {
  readonly id: UUIDv7;
  name: string;
  verified: boolean;
  skillCount: number;
}

export interface MarketplaceSearchResult {
  query: string;
  results: MarketplaceSkillRef[];
  totalCount: number;
  page: number;
  pageSize: number;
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
  installCount: number;
  rating: number;
  ratingCount: number;
  lastAuditedAt: IsoDateString | null;
  securityStatus: SecurityStatus;
}

export interface MarketplaceInstallPlan {
  skillRef: MarketplaceSkillRef;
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
  readonly marketplaceId: string;
  installedVersion: string;
  latestVersion: string | null;
  installedAt: IsoDateString;
  lastCheckedAt: IsoDateString;
}

export interface SkillUpdateRecord {
  readonly id: UUIDv7;
  readonly skillId: UUIDv7;
  fromVersion: string;
  toVersion: string;
  changesDescription: string;
  updatedAt: IsoDateString;
}
