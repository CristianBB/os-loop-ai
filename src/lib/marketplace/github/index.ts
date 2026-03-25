export { GitHubFetchError, createGitHubHttpClient } from './github-http-client';
export type { GitHubHttpClient, GitHubHttpClientOptions } from './github-http-client';

export { parseGitHubRepoUrl } from './github-url-parser';
export type { GitHubRepoCoordinates } from './github-url-parser';

export { resolveRepositoryIndex } from './marketplace-repository-index-resolver';
export type { IndexResolverDeps } from './marketplace-repository-index-resolver';

export {
  resolveSkillManifest,
  resolveSkillModuleSource,
  resolveSkillDocs,
  resolveSkillArtifacts,
} from './marketplace-skill-manifest-resolver';
export type { ManifestResolverDeps } from './marketplace-skill-manifest-resolver';

export { createGitSourceAdapter } from './marketplace-git-source-adapter';
export type { GitSourceAdapterDeps } from './marketplace-git-source-adapter';

export { searchRepositoryIndices } from './marketplace-repository-search-service';
export type {
  RepositorySearchIndex,
  RepositorySearchOptions,
  RepositorySearchResultEntry,
  RepositorySearchResult,
} from './marketplace-repository-search-service';

export { createOfficialGitHubMarketplaceAdapter } from './official-github-marketplace-adapter';
export type { OfficialGitHubMarketplaceAdapterOptions } from './official-github-marketplace-adapter';

export { createCustomGitRepositoryMarketplaceAdapter } from './custom-git-repository-marketplace-adapter';
export type { CustomGitRepositoryMarketplaceAdapterOptions } from './custom-git-repository-marketplace-adapter';
