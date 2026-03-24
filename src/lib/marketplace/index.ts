export type { MarketplaceRepositoryAdapter } from './marketplace-repository-adapter';

export type { MarketplaceServiceDeps, RepositoryArtifactExport } from './marketplace-service';
export {
  evaluateCompatibility,
  computeSearchRelevance,
  approveInstallPlan,
  disableMarketplaceSkill,
  forkSkill,
  searchRepositories,
  installFromRepository,
  createRepositoryInstallPlan,
  updateFromRepository,
  preparePublicationPayload,
  exportAsRepositoryArtifact,
  checkForRepositoryUpdates,
} from './marketplace-service';

export type { MarketplaceHandlerDeps } from './marketplace-handler';
export { createMarketplaceHandler } from './marketplace-handler';

export { createNoopRepositoryAdapter } from './noop-repository-adapter';

export {
  createGitSourceAdapter,
  createOfficialGitHubMarketplaceAdapter,
  createCustomGitRepositoryMarketplaceAdapter,
  searchRepositoryIndices,
  GitHubFetchError,
  createGitHubHttpClient,
  parseGitHubRepoUrl,
  resolveRepositoryIndex,
  resolveSkillManifest,
  resolveSkillModuleSource,
  resolveSkillDocs,
  resolveSkillArtifacts,
} from './github';

export type {
  GitHubHttpClient,
  GitHubHttpClientOptions,
  GitHubRepoCoordinates,
  GitSourceAdapterDeps,
  OfficialGitHubMarketplaceAdapterOptions,
  CustomGitRepositoryMarketplaceAdapterOptions,
  RepositorySearchIndex,
  RepositorySearchOptions,
  RepositorySearchResultEntry,
  RepositorySearchResult,
  IndexResolverDeps,
  ManifestResolverDeps,
} from './github';

export type { RepositorySourceManagerDeps } from './repository-source-manager';
export {
  OFFICIAL_REPOSITORY_URL,
  getRepositorySources,
  getEnabledRepositorySources,
  addRepositorySource,
  removeRepositorySource,
  enableRepositorySource,
  disableRepositorySource,
  getDefaultOfficialSource,
} from './repository-source-manager';
