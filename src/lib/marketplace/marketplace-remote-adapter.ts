import type {
  MarketplaceSkillRef,
  MarketplaceSearchResult,
  MarketplaceTrustReport,
  MarketplacePublisher,
  SkillManifest,
  SkillExportPackage,
} from '@/types';

export interface MarketplaceSearchFilters {
  category?: string;
  capability?: string;
  author?: string;
  minRating?: number;
  verified?: boolean;
}

export interface MarketplaceSkillDetails {
  ref: MarketplaceSkillRef;
  trust: MarketplaceTrustReport;
  publisher: MarketplacePublisher;
  manifest: SkillManifest;
  requiredBindings: string[];
  latestVersion: string;
}

export interface MarketplaceRemoteAdapter {
  search(
    query: string,
    filters: MarketplaceSearchFilters | null,
    page: number,
    pageSize: number,
  ): Promise<MarketplaceSearchResult>;

  getSkillDetails(marketplaceId: string): Promise<MarketplaceSkillDetails>;

  fetchSkillPackage(marketplaceId: string, version: string): Promise<SkillExportPackage>;

  getLatestVersion(marketplaceId: string): Promise<string>;

  preparePublishPayload(
    pkg: SkillExportPackage,
  ): Promise<{ payload: Record<string, unknown>; valid: boolean; errors: string[] }>;
}
