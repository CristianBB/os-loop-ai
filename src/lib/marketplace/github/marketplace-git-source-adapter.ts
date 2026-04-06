import type { SkillManifest, IsoDateString } from '@/types';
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
  resolveSkillModuleSource,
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
    async listSkills(repoUrl: string, branchOverride?: string | null): Promise<RepositorySkillEntry[]> {
      const coords = parseGitHubRepoUrl(repoUrl, branchOverride);
      return resolveRepositoryIndex({ httpClient: deps.httpClient }, coords);
    },

    async getSkillManifest(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<SkillManifest> {
      const coords = parseGitHubRepoUrl(repoUrl, branchOverride);
      return resolveSkillManifest({ httpClient: deps.httpClient }, coords, skillSlug);
    },

    async getSkillExecution(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<string> {
      const coords = parseGitHubRepoUrl(repoUrl, branchOverride);
      return resolveSkillModuleSource({ httpClient: deps.httpClient }, coords, skillSlug);
    },

    async getSkillDocs(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<string | null> {
      const coords = parseGitHubRepoUrl(repoUrl, branchOverride);
      return resolveSkillDocs({ httpClient: deps.httpClient }, coords, skillSlug);
    },

    async fetchSkillArtifacts(
      repoUrl: string,
      skillSlug: string,
      version: string,
      branchOverride?: string | null,
    ): Promise<RepositorySkillArtifacts> {
      const coords = parseGitHubRepoUrl(repoUrl, branchOverride);
      return resolveSkillArtifacts({ httpClient: deps.httpClient }, coords, skillSlug, version);
    },

    async getSkillVersion(repoUrl: string, skillSlug: string, branchOverride?: string | null): Promise<string> {
      const coords = parseGitHubRepoUrl(repoUrl, branchOverride);
      const url = `https://raw.githubusercontent.com/${coords.owner}/${coords.repo}/${coords.branch}/${coords.skillsDirectory}/${skillSlug}/manifest.json`;
      const data = await deps.httpClient.fetchJson<{ version?: string }>(url);
      return data.version ?? 'unknown';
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
