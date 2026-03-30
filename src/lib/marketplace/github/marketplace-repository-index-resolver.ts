import type { RepositorySkillEntry } from '@/types/marketplace-repository';
import type { GitHubHttpClient } from './github-http-client';
import type { GitHubRepoCoordinates } from './github-url-parser';

export interface IndexResolverDeps {
  httpClient: GitHubHttpClient;
}

interface ContentsApiEntry {
  name: string;
  type: string;
  path: string;
}

interface ManifestWithMeta {
  name: string;
  description: string;
  version: string;
  author: string;
  tags?: string[];
  compatibilityRequirements?: string[];
  supportedPlatforms?: string[];
  bridgeRequirement?: string;
}

function rawUrl(coords: GitHubRepoCoordinates, path: string): string {
  return `https://raw.githubusercontent.com/${coords.owner}/${coords.repo}/${coords.branch}/${path}`;
}

function contentsApiUrl(coords: GitHubRepoCoordinates): string {
  return `https://api.github.com/repos/${coords.owner}/${coords.repo}/contents/${coords.skillsDirectory}?ref=${coords.branch}`;
}

async function resolveViaIndexFile(
  deps: IndexResolverDeps,
  coords: GitHubRepoCoordinates,
): Promise<RepositorySkillEntry[] | null> {
  const indexPath = `${coords.skillsDirectory}/index.json`;
  const text = await deps.httpClient.fetchOptionalText(rawUrl(coords, indexPath));
  if (text === null) {
    return null;
  }
  return JSON.parse(text) as RepositorySkillEntry[];
}

async function resolveViaContentsApi(
  deps: IndexResolverDeps,
  coords: GitHubRepoCoordinates,
): Promise<RepositorySkillEntry[]> {
  const entries = await deps.httpClient.fetchJson<ContentsApiEntry[]>(contentsApiUrl(coords));
  const directories = entries.filter((e) => e.type === 'dir');

  const results: RepositorySkillEntry[] = [];

  for (const dir of directories) {
    try {
      const manifestUrl = rawUrl(coords, `${dir.path}/manifest.json`);
      const manifest = await deps.httpClient.fetchJson<ManifestWithMeta>(manifestUrl);

      results.push({
        name: manifest.name,
        description: manifest.description,
        version: manifest.version,
        author: manifest.author,
        folderPath: dir.path,
        tags: manifest.tags ?? [],
        compatibilityRequirements: manifest.compatibilityRequirements,
        supportedPlatforms: manifest.supportedPlatforms,
        bridgeRequirement: manifest.bridgeRequirement,
      });
    } catch {
      // Skip skills with missing or invalid manifest
    }
  }

  return results;
}

export async function resolveRepositoryIndex(
  deps: IndexResolverDeps,
  coords: GitHubRepoCoordinates,
): Promise<RepositorySkillEntry[]> {
  const indexResult = await resolveViaIndexFile(deps, coords);
  if (indexResult !== null) {
    return indexResult;
  }

  return resolveViaContentsApi(deps, coords);
}
