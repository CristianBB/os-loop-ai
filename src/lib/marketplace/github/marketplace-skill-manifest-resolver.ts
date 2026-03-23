import type { SkillManifest, SkillStep } from '@/types';
import type { RepositorySkillArtifacts } from '@/types/marketplace-repository';
import type { GitHubHttpClient } from './github-http-client';
import type { GitHubRepoCoordinates } from './github-url-parser';

export interface ManifestResolverDeps {
  httpClient: GitHubHttpClient;
}

interface ManifestFile extends SkillManifest {
  name: string;
  description: string;
  version: string;
  author: string;
}

interface ExecutionFile {
  steps: SkillStep[];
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

  return {
    capabilities: data.capabilities,
    requiredBindings: data.requiredBindings,
    permissions: data.permissions,
    inputSchema: data.inputSchema,
    outputSchema: data.outputSchema,
    compatibilityRequirements: data.compatibilityRequirements,
  };
}

export async function resolveSkillExecution(
  deps: ManifestResolverDeps,
  coords: GitHubRepoCoordinates,
  skillSlug: string,
): Promise<SkillStep[]> {
  const url = rawUrl(coords, skillSlug, 'execution.json');
  const text = await deps.httpClient.fetchOptionalText(url);

  if (text === null) {
    return [{ type: 'return', value: null } as SkillStep];
  }

  const data = JSON.parse(text) as ExecutionFile;
  return data.steps;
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

  const [steps, docs, configSchema] = await Promise.all([
    resolveSkillExecution(deps, coords, skillSlug),
    resolveSkillDocs(deps, coords, skillSlug),
    resolveConfigSchema(deps, coords, skillSlug),
  ]);

  const manifest: SkillManifest = {
    capabilities: fullManifest.capabilities,
    requiredBindings: fullManifest.requiredBindings,
    permissions: fullManifest.permissions,
    inputSchema: fullManifest.inputSchema,
    outputSchema: fullManifest.outputSchema,
    compatibilityRequirements: fullManifest.compatibilityRequirements,
  };

  return {
    manifest,
    steps,
    executionDefinition: { steps },
    docs,
    configSchema,
    version: fullManifest.version ?? version,
    author: fullManifest.author,
    name: fullManifest.name,
    description: fullManifest.description,
  };
}
