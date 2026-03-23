import type { SkillManifest, SkillStep, IsoDateString } from '@/types';
import type {
  RepositorySkillEntry,
  RepositorySkillArtifacts,
  RepositoryMetadata,
} from '@/types/marketplace-repository';
import type { MarketplaceRepositoryAdapter } from '../marketplace-repository-adapter';
import type { GitHubHttpClient } from './github-http-client';
import { parseGitHubRepoUrl } from './github-url-parser';
import { resolveRepositoryIndex } from './marketplace-repository-index-resolver';
import {
  resolveSkillManifest,
  resolveSkillExecution,
  resolveSkillDocs,
  resolveSkillArtifacts,
} from './marketplace-skill-manifest-resolver';

export interface GitSourceAdapterDeps {
  httpClient: GitHubHttpClient;
}

interface GitHubRepoApiResponse {
  stargazers_count: number;
  pushed_at: string;
}

export function createGitSourceAdapter(deps: GitSourceAdapterDeps): MarketplaceRepositoryAdapter {
  return {
    async listSkills(repoUrl: string): Promise<RepositorySkillEntry[]> {
      const coords = parseGitHubRepoUrl(repoUrl);
      return resolveRepositoryIndex({ httpClient: deps.httpClient }, coords);
    },

    async getSkillManifest(repoUrl: string, skillSlug: string): Promise<SkillManifest> {
      const coords = parseGitHubRepoUrl(repoUrl);
      return resolveSkillManifest({ httpClient: deps.httpClient }, coords, skillSlug);
    },

    async getSkillExecution(repoUrl: string, skillSlug: string): Promise<SkillStep[]> {
      const coords = parseGitHubRepoUrl(repoUrl);
      return resolveSkillExecution({ httpClient: deps.httpClient }, coords, skillSlug);
    },

    async getSkillDocs(repoUrl: string, skillSlug: string): Promise<string | null> {
      const coords = parseGitHubRepoUrl(repoUrl);
      return resolveSkillDocs({ httpClient: deps.httpClient }, coords, skillSlug);
    },

    async fetchSkillArtifacts(
      repoUrl: string,
      skillSlug: string,
      version: string,
    ): Promise<RepositorySkillArtifacts> {
      const coords = parseGitHubRepoUrl(repoUrl);
      return resolveSkillArtifacts({ httpClient: deps.httpClient }, coords, skillSlug, version);
    },

    async getRepositoryMetadata(repoUrl: string): Promise<RepositoryMetadata> {
      try {
        const coords = parseGitHubRepoUrl(repoUrl);
        const apiUrl = `https://api.github.com/repos/${coords.owner}/${coords.repo}`;
        const data = await deps.httpClient.fetchJson<GitHubRepoApiResponse>(apiUrl);
        return {
          stars: data.stargazers_count ?? null,
          lastCommitAt: (data.pushed_at as IsoDateString) ?? null,
        };
      } catch {
        return { stars: null, lastCommitAt: null };
      }
    },
  };
}
