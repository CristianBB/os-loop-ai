import type { SkillManifest } from '@/types';
import type { RepositorySkillArtifacts } from '@/types/marketplace-repository';
import type { GitHubHttpClient } from './github-http-client';
import type { GitHubRepoCoordinates } from './github-url-parser';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';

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

  return normalizeManifest({
    schemaVersion: data.schemaVersion ?? '2.0',
    capabilities: data.capabilities,
    requiredBindings: data.requiredBindings,
    permissions: data.permissions,
    inputSchema: data.inputSchema,
    outputSchema: data.outputSchema,
    compatibilityRequirements: data.compatibilityRequirements,
    oauth: data.oauth ?? [],
    llmUsage: data.llmUsage ?? [],
    wasm: data.wasm ?? [],
    views: data.views ?? [],
    tools: data.tools ?? [],
    lifecycleHooks: data.lifecycleHooks ?? [],
    sandbox: data.sandbox ?? {
      isolation: 'standard',
      maxExecutionMs: 30_000,
      maxMemoryMB: 128,
      allowedGlobals: [],
      networkRules: [],
    },
  });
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
): Promise<string | null> {
  const url = rawUrl(coords, skillSlug, 'docs.md');
  return deps.httpClient.fetchOptionalText(url);
}

async function resolveConfigSchema(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
): Promise<Record<string, unknown> | null> {
  const url = rawUrl(coords, skillSlug, 'config-schema.json');
  const text = await deps.httpClient.fetchOptionalText(url);
  if (text === null) {
    return null;
  }
  return JSON.parse(text) as Record<string, unknown>;
}

export async function resolveSkillArtifacts(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
  version: string,
): Promise<RepositorySkillArtifacts> {
  const manifestUrl = rawUrl(coords, skillSlug, 'manifest.json');
  const fullManifest = await deps.httpClient.fetchJson<ManifestFile>(manifestUrl);

  const [moduleSource, docs, configSchema] = await Promise.all([
    resolveSkillModuleSource(deps, coords, skillSlug),
    resolveSkillDocs(deps, coords, skillSlug),
    resolveConfigSchema(deps, coords, skillSlug),
  ]);

  const manifest: SkillManifest = normalizeManifest({
    schemaVersion: fullManifest.schemaVersion ?? '2.0',
    capabilities: fullManifest.capabilities,
    requiredBindings: fullManifest.requiredBindings,
    permissions: fullManifest.permissions,
    inputSchema: fullManifest.inputSchema,
    outputSchema: fullManifest.outputSchema,
    compatibilityRequirements: fullManifest.compatibilityRequirements,
    oauth: fullManifest.oauth ?? [],
    llmUsage: fullManifest.llmUsage ?? [],
    wasm: fullManifest.wasm ?? [],
    views: fullManifest.views ?? [],
    tools: fullManifest.tools ?? [],
    lifecycleHooks: fullManifest.lifecycleHooks ?? [],
    sandbox: fullManifest.sandbox ?? {
      isolation: 'standard',
      maxExecutionMs: 30_000,
      maxMemoryMB: 128,
      allowedGlobals: [],
      networkRules: [],
    },
  });

  return {
    manifest,
    moduleSource,
    docs,
    configSchema,
    version: fullManifest.version ?? version,
    author: fullManifest.author,
    name: fullManifest.name,
    description: fullManifest.description,
  };
}
