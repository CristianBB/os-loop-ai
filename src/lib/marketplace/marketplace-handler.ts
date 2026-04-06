import {
  searchRepositories,
  createRepositoryInstallPlan,
  approveInstallPlan,
  installFromRepository,
  evaluateCompatibility,
  type MarketplaceServiceDeps,
} from './marketplace-service';

export interface MarketplaceHandlerDeps {
  marketplaceServiceDeps: MarketplaceServiceDeps;
}

export interface MarketplaceSearchResultEntry {
  type: 'marketplace_search';
  resultCount: number;
  results: Array<{
    sourceRepositoryId: string;
    skillSlug: string;
    title: string;
    shortDescription: string;
    sourceRepositoryUrl: string;
  }>;
  sourcesSummary: Array<{
    sourceId: string;
    sourceLabel: string;
    status: string;
    resultCount: number;
    errorMessage?: string;
  }>;
}

export interface SkillInstallResultEntry {
  type: 'skill_install';
  skillId: string;
  version: string;
  sourceRepositoryId: string;
  sourceRepositoryUrl: string;
  slug: string;
  name: string;
  hasViews: boolean;
  workspaceSupport: string;
  executionMode: string;
}

export interface MarketplaceGetDetailsResultEntry {
  title: string;
  description: string;
  version: string;
  author: string;
  capabilities: string[];
  compatibility: { status: string; warnings: string[] };
  trust: { isOfficial: boolean; securityStatus: string };
  requiredPermissions: string[];
  requiredBindings: string[];
}

export function createMarketplaceHandler(deps: MarketplaceHandlerDeps): {
  handleMarketplaceSearch: (query: string, filters: Record<string, unknown> | null) => Promise<MarketplaceSearchResultEntry>;
  handleSkillInstall: (sourceRepositoryId: string, skillSlug: string) => Promise<SkillInstallResultEntry>;
  handleGetDetails: (sourceRepositoryId: string, skillSlug: string) => Promise<MarketplaceGetDetailsResultEntry>;
} {
  return {
    async handleMarketplaceSearch(
      query: string,
      filters: Record<string, unknown> | null,
    ): Promise<MarketplaceSearchResultEntry> {
      const searchResult = await searchRepositories(
        deps.marketplaceServiceDeps,
        query,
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

    async handleSkillInstall(sourceRepositoryId: string, skillSlug: string): Promise<SkillInstallResultEntry> {
      const plan = await createRepositoryInstallPlan(
        deps.marketplaceServiceDeps,
        sourceRepositoryId,
        skillSlug,
      );
      const installResult = await installFromRepository(
        deps.marketplaceServiceDeps,
        sourceRepositoryId,
        skillSlug,
        'latest',
        approveInstallPlan(plan),
      );

      return {
        type: 'skill_install',
        skillId: installResult.skillId,
        version: installResult.version,
        sourceRepositoryId: installResult.sourceRepositoryId,
        sourceRepositoryUrl: installResult.sourceRepositoryUrl,
        slug: installResult.slug,
        name: installResult.name,
        hasViews: installResult.hasViews,
        workspaceSupport: installResult.workspaceSupport,
        executionMode: installResult.executionMode,
      };
    },

    async handleGetDetails(
      sourceRepositoryId: string,
      skillSlug: string,
    ): Promise<MarketplaceGetDetailsResultEntry> {
      const plan = await createRepositoryInstallPlan(
        deps.marketplaceServiceDeps,
        sourceRepositoryId,
        skillSlug,
      );

      const ref = plan.skillRef;
      return {
        title: ref.title,
        description: ref.shortDescription,
        version: ref.version,
        author: ref.publisher.name,
        capabilities: ref.tags,
        compatibility: {
          status: ref.compatibility?.status ?? 'unknown',
          warnings: ref.compatibility?.warnings ?? [],
        },
        trust: {
          isOfficial: ref.trust.isOfficial,
          securityStatus: ref.trust.securityStatus,
        },
        requiredPermissions: plan.requiredPermissions,
        requiredBindings: plan.requiredBindings,
      };
    },
  };
}
