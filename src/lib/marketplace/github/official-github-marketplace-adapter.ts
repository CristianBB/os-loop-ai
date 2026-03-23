import type { MarketplaceRepositoryAdapter } from '../marketplace-repository-adapter';
import { createGitHubHttpClient } from './github-http-client';
import { createGitSourceAdapter } from './marketplace-git-source-adapter';

export interface OfficialGitHubMarketplaceAdapterOptions {
  authToken?: string;
  fetch?: typeof globalThis.fetch;
}

export function createOfficialGitHubMarketplaceAdapter(
  options: OfficialGitHubMarketplaceAdapterOptions = {},
): MarketplaceRepositoryAdapter {
  const httpClient = createGitHubHttpClient({
    authToken: options.authToken ?? null,
    fetch: options.fetch,
  });

  return createGitSourceAdapter({ httpClient });
}
