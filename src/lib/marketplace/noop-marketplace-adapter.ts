import type { MarketplaceSearchResult, SkillExportPackage } from '@/types';
import type {
  MarketplaceRemoteAdapter,
  MarketplaceSearchFilters,
  MarketplaceSkillDetails,
} from './marketplace-remote-adapter';

export function createNoopMarketplaceAdapter(): MarketplaceRemoteAdapter {
  return {
    async search(
      query: string,
      _filters: MarketplaceSearchFilters | null,
      page: number,
      pageSize: number,
    ): Promise<MarketplaceSearchResult> {
      return {
        query,
        results: [],
        totalCount: 0,
        page,
        pageSize,
      };
    },

    async getSkillDetails(_marketplaceId: string): Promise<MarketplaceSkillDetails> {
      throw new Error('No remote marketplace configured');
    },

    async fetchSkillPackage(
      _marketplaceId: string,
      _version: string,
    ): Promise<SkillExportPackage> {
      throw new Error('No remote marketplace configured');
    },

    async getLatestVersion(_marketplaceId: string): Promise<string> {
      throw new Error('No remote marketplace configured');
    },

    async preparePublishPayload(
      _pkg: SkillExportPackage,
    ): Promise<{ payload: Record<string, unknown>; valid: boolean; errors: string[] }> {
      throw new Error('No remote marketplace configured');
    },
  };
}
