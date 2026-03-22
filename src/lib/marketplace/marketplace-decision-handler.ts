import type {
  MarketplaceSearchDecision,
  SkillInstallDecision,
  MarketplaceSearchResultEntry,
  SkillInstallResult,
} from '@/types';
import type { DecisionHandler } from '@/lib/runtime/agent-runtime-engine';
import {
  search,
  createInstallPlan,
  approveInstallPlan,
  installSkill,
  type MarketplaceServiceDeps,
} from './marketplace-service';

export interface MarketplaceDecisionHandlerDeps {
  marketplaceServiceDeps: MarketplaceServiceDeps;
}

export function createMarketplaceDecisionHandler(deps: MarketplaceDecisionHandlerDeps): {
  handleMarketplaceSearch: DecisionHandler['handleMarketplaceSearch'];
  handleSkillInstall: DecisionHandler['handleSkillInstall'];
} {
  return {
    async handleMarketplaceSearch(
      decision: MarketplaceSearchDecision,
    ): Promise<MarketplaceSearchResultEntry> {
      const searchResult = await search(
        deps.marketplaceServiceDeps,
        decision.query,
        decision.filters as import('./marketplace-remote-adapter').MarketplaceSearchFilters | null,
        1,
        10,
      );

      return {
        type: 'marketplace_search',
        resultCount: searchResult.results.length,
        results: searchResult.results.map((ref) => ({
          id: ref.marketplaceId,
          name: ref.name,
          description: ref.description,
        })),
      };
    },

    async handleSkillInstall(decision: SkillInstallDecision): Promise<SkillInstallResult> {
      const plan = await createInstallPlan(
        deps.marketplaceServiceDeps,
        decision.marketplaceSkillId,
      );
      const { skillId, version } = await installSkill(
        deps.marketplaceServiceDeps,
        decision.marketplaceSkillId,
        approveInstallPlan(plan),
      );

      return {
        type: 'skill_install',
        skillId,
        version,
      };
    },
  };
}
