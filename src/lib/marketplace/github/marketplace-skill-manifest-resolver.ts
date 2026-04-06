import type { SkillManifest } from '@/types';
import type { RepositorySkillArtifacts } from '@/types/marketplace-repository';
import type { GitHubHttpClient } from './github-http-client';
import type { GitHubRepoCoordinates } from './github-url-parser';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';
import { bundleSkillUi } from '@/lib/skills/skill-ui-bundler';

export interface ManifestResolverDeps {
  httpClient: GitHubHttpClient;
}

interface ManifestFile extends SkillManifest {
  name: string;
  description: string;
  version: string;
  author: string;
}

function rawUrl(coords: GitHubRepoCoordinates, skillSlug: string, fileName: string): string {
  return `https://raw.githubusercontent.com/${coords.owner}/${coords.repo}/${coords.branch}/${coords.skillsDirectory}/${skillSlug}/${fileName}`;
}

export async function resolveSkillManifest(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
): Promise<SkillManifest> {
  const url = rawUrl(coords, skillSlug, 'manifest.json');
  const data = await deps.httpClient.fetchJson<ManifestFile>(url);

  return normalizeManifest(data);
}

export async function resolveSkillModuleSource(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
): Promise<string> {
  const url = rawUrl(coords, skillSlug, 'module.ts');
  const text = await deps.httpClient.fetchOptionalText(url);

  if (text === null) {
    return '';
  }

  return text;
}

export async function resolveSkillDocs(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
  knownFiles?: Set<string> | null,
): Promise<string | null> {
  if (knownFiles && !knownFiles.has('docs.md')) {
    return null;
  }
  const url = rawUrl(coords, skillSlug, 'docs.md');
  return deps.httpClient.fetchOptionalText(url);
}

async function resolveConfigSchema(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
  knownFiles?: Set<string> | null,
): Promise<Record<string, unknown> | null> {
  if (knownFiles && !knownFiles.has('config-schema.json')) {
    return null;
  }
  const url = rawUrl(coords, skillSlug, 'config-schema.json');
  const text = await deps.httpClient.fetchOptionalText(url);
  if (text === null) {
    return null;
  }
  return JSON.parse(text) as Record<string, unknown>;
}

export async function resolveSkillUiModuleSource(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
  manifest?: { views?: Array<{ entryComponent: string }> },
  knownFiles?: Set<string> | null,
): Promise<string | null> {
  if (manifest && (!manifest.views || manifest.views.length === 0)) {
    return null;
  }

  // If knownFiles is null/undefined, listing is unavailable — fall back to probing
  const hasFile = (rel: string) => !knownFiles || knownFiles.has(rel);

  // Try pre-bundled files first
  if (hasFile('ui-module.js')) {
    const result = await deps.httpClient.fetchOptionalText(rawUrl(coords, skillSlug, 'ui-module.js'));
    if (result !== null) return result;
  }

  if (hasFile('ui-module.mjs')) {
    const altResult = await deps.httpClient.fetchOptionalText(rawUrl(coords, skillSlug, 'ui-module.mjs'));
    if (altResult !== null) return altResult;
  }

  // Fall back to bundling from raw UI source files
  if (manifest?.views && manifest.views.length > 0 && hasFile('ui/index.ts')) {
    const entryCheck = await deps.httpClient.fetchOptionalText(
      rawUrl(coords, skillSlug, 'ui/index.ts'),
    );
    if (entryCheck !== null) {
      const baseFetcher = async (relativePath: string) =>
        deps.httpClient.fetchOptionalText(rawUrl(coords, skillSlug, relativePath));
      // If we have a file listing, skip HTTP requests for paths that don't exist
      const fetcher = knownFiles
        ? async (relativePath: string) =>
            knownFiles.has(relativePath) ? baseFetcher(relativePath) : null
        : baseFetcher;
      return bundleSkillUi(fetcher, manifest.views);
    }
  }

  return null;
}

export async function resolveSkillArtifacts(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
  version: string,
): Promise<RepositorySkillArtifacts> {
  const manifestUrl = rawUrl(coords, skillSlug, 'manifest.json');
  const [fullManifest, knownFiles] = await Promise.all([
    deps.httpClient.fetchJson<ManifestFile>(manifestUrl),
    listSkillFiles(deps, coords, skillSlug),
  ]);
  const manifest: SkillManifest = normalizeManifest(fullManifest);

  const [moduleSource, uiModuleSource, docs, configSchema] = await Promise.all([
    resolveSkillModuleSource(deps, coords, skillSlug),
    resolveSkillUiModuleSource(deps, coords, skillSlug, manifest, knownFiles),
    resolveSkillDocs(deps, coords, skillSlug, knownFiles),
    resolveConfigSchema(deps, coords, skillSlug, knownFiles),
  ]);

  return {
    manifest,
    moduleSource,
    uiModuleSource,
    docs,
    configSchema,
    version: fullManifest.version ?? version,
    author: fullManifest.author,
    name: fullManifest.name,
    description: fullManifest.description,
  };
}

/**
 * Fetches the file listing for a skill directory using the GitHub Trees API.
 * Returns a Set of relative paths (relative to the skill root).
 * Returns null on failure — callers revert to probing.
 */
async function listSkillFiles(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
): Promise<Set<string> | null> {
  const prefix = `${coords.skillsDirectory}/${skillSlug}/`;
  const url = `https://api.github.com/repos/${coords.owner}/${coords.repo}/git/trees/${encodeURIComponent(coords.branch)}?recursive=1`;

  try {
    const tree = await deps.httpClient.fetchJson<{
      tree: Array<{ path: string; type: string }>;
    }>(url);
    const files = new Set<string>();
    for (const entry of tree.tree) {
      if (entry.type === 'blob' && entry.path.startsWith(prefix)) {
        files.add(entry.path.slice(prefix.length));
      }
    }
    // Return null if listing succeeded but found no files for this skill,
    // or if the listing is non-empty. null means "listing unavailable" (fall back to probing).
    return files.size > 0 ? files : null;
  } catch {
    return null;
  }
}
