import type { MarketplaceRepositoryAdapter } from '../marketplace-repository-adapter';
import { createGitHubHttpClient } from './github-http-client';
import { createGitSourceAdapter } from './marketplace-git-source-adapter';

export interface CustomGitRepositoryMarketplaceAdapterOptions {
  authToken?: string;
  fetch?: typeof globalThis.fetch;
}

export function createCustomGitRepositoryMarketplaceAdapter(
  options: CustomGitRepositoryMarketplaceAdapterOptions = {},
): MarketplaceRepositoryAdapter {
  const httpClient = createGitHubHttpClient({
    authToken: options.authToken ?? null,
    fetch: options.fetch,
  });

  return createGitSourceAdapter({ httpClient });
}
