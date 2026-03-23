import type {
  MarketplaceSearchDecision,
  SkillInstallDecision,
  MarketplaceSearchResultEntry,
  SkillInstallResult,
} from '@/types';
import type { DecisionHandler } from '@/lib/runtime/agent-runtime-engine';
import {
  searchRepositories,
  createRepositoryInstallPlan,
  approveInstallPlan,
  installFromRepository,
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
      const searchResult = await searchRepositories(
        deps.marketplaceServiceDeps,
        decision.query,
        1,
        10,
      );

      return {
        type: 'marketplace_search',
        resultCount: searchResult.results.length,
        results: searchResult.results.map((ref) => ({
          sourceRepositoryId: ref.sourceRepositoryId,
          skillSlug: ref.skillSlug,
          title: ref.title,
          shortDescription: ref.shortDescription,
          sourceRepositoryUrl: ref.sourceRepositoryUrl,
        })),
        sourcesSummary: searchResult.sourcesSummary,
      };
    },

    async handleSkillInstall(decision: SkillInstallDecision): Promise<SkillInstallResult> {
      const plan = await createRepositoryInstallPlan(
        deps.marketplaceServiceDeps,
        decision.sourceRepositoryId,
        decision.skillSlug,
      );
      const { skillId, version, sourceRepositoryId, sourceRepositoryUrl } = await installFromRepository(
        deps.marketplaceServiceDeps,
        decision.sourceRepositoryId,
        decision.skillSlug,
        'latest',
        approveInstallPlan(plan),
      );

      return {
        type: 'skill_install',
        skillId,
        version,
        sourceRepositoryId,
        sourceRepositoryUrl,
      };
    },
  };
}
