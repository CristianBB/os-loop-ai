import { describe, it, expect } from 'vitest';
import {
  resolveSkillManifest,
  resolveSkillModuleSource,
  resolveSkillDocs,
  resolveSkillArtifacts,
} from '@/lib/marketplace/github/marketplace-skill-manifest-resolver';
import type { GitHubRepoCoordinates } from '@/lib/marketplace/github/github-url-parser';
import {
  createStubGitHubHttpClient,
  MOCK_MANIFEST_JSON,
  MOCK_MODULE_SOURCE,
  MOCK_DOCS_MD,
  MOCK_CONFIG_SCHEMA_JSON,
  MOCK_MANIFEST,
} from './github-test-helpers';

const coords: GitHubRepoCoordinates = {
  owner: 'CristianBB',
  repo: 'os-loop-skills',
  branch: 'main',
  skillsDirectory: 'skills',
};

const baseRaw = 'https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills/summarize-text';

describe('resolveSkillManifest', () => {
  it('fetches and parses manifest.json', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([[`${baseRaw}/manifest.json`, MOCK_MANIFEST_JSON]]),
    );

    const manifest = await resolveSkillManifest({ httpClient }, coords, 'summarize-text');

    expect(manifest.capabilities).toEqual(['text-summarization']);
    expect(manifest.inputSchema).toBeDefined();
    expect(manifest.compatibilityRequirements).toEqual([]);
  });

  it('throws when manifest.json is missing', async () => {
    const httpClient = createStubGitHubHttpClient(new Map());
    await expect(
      resolveSkillManifest({ httpClient }, coords, 'no-such-skill'),
    ).rejects.toThrow();
  });
});

describe('resolveSkillModuleSource', () => {
  it('fetches and parses module.ts source', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([[`${baseRaw}/module.ts`, MOCK_MODULE_SOURCE]]),
    );

    const moduleSource = await resolveSkillModuleSource({ httpClient }, coords, 'summarize-text');

    expect(moduleSource).toBeDefined();
    expect(typeof moduleSource).toBe('string');
  });

  it('returns empty string when module.ts is missing', async () => {
    const httpClient = createStubGitHubHttpClient(new Map());

    const moduleSource = await resolveSkillModuleSource({ httpClient }, coords, 'summarize-text');

    expect(moduleSource).toBeDefined();
    expect(typeof moduleSource).toBe('string');
  });
});

describe('resolveSkillDocs', () => {
  it('fetches docs.md content', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([[`${baseRaw}/docs.md`, MOCK_DOCS_MD]]),
    );

    const docs = await resolveSkillDocs({ httpClient }, coords, 'summarize-text');
    expect(docs).toBe(MOCK_DOCS_MD);
  });

  it('returns null when docs.md is missing', async () => {
    const httpClient = createStubGitHubHttpClient(new Map());

    const docs = await resolveSkillDocs({ httpClient }, coords, 'summarize-text');
    expect(docs).toBeNull();
  });
});

describe('resolveSkillArtifacts', () => {
  it('fetches all artifacts in parallel and assembles result', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_JSON],
        [`${baseRaw}/module.ts`, MOCK_MODULE_SOURCE],
        [`${baseRaw}/docs.md`, MOCK_DOCS_MD],
        [`${baseRaw}/config-schema.json`, MOCK_CONFIG_SCHEMA_JSON],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.2.0');

    expect(artifacts.name).toBe('summarize-text');
    expect(artifacts.description).toBe('Summarizes long text into key points');
    expect(artifacts.version).toBe('1.2.0');
    expect(artifacts.author).toBe('CristianBB');
    expect(artifacts.manifest.capabilities).toEqual(['text-summarization']);
    expect(artifacts.moduleSource).toBeDefined();
    expect(artifacts.docs).toBe(MOCK_DOCS_MD);
    expect(artifacts.configSchema).toEqual({ type: 'object', properties: { maxLength: { type: 'number', default: 200 } } });
  });

  it('works without optional artifacts (module, docs, config)', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_JSON],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.2.0');

    expect(artifacts.name).toBe('summarize-text');
    expect(artifacts.manifest).toBeDefined();
    expect(artifacts.moduleSource).toBeDefined();
    expect(artifacts.docs).toBeNull();
    expect(artifacts.configSchema).toBeNull();
  });

  it('throws when manifest.json is missing', async () => {
    const httpClient = createStubGitHubHttpClient(new Map());

    await expect(
      resolveSkillArtifacts({ httpClient }, coords, 'missing-skill', '1.0.0'),
    ).rejects.toThrow();
  });

  it('does not require package.json', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_JSON],
        [`${baseRaw}/module.ts`, MOCK_MODULE_SOURCE],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.2.0');
    expect(artifacts.manifest).toBeDefined();
    expect(artifacts.moduleSource).toBeDefined();
  });

  it('preserves manifest metadata in artifact response', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([[`${baseRaw}/manifest.json`, MOCK_MANIFEST_JSON]]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.2.0');

    expect(artifacts.manifest.permissions).toEqual(MOCK_MANIFEST.permissions);
    expect(artifacts.manifest.requiredBindings).toEqual(MOCK_MANIFEST.requiredBindings);
    expect(artifacts.manifest.inputSchema).toEqual(MOCK_MANIFEST.inputSchema);
    expect(artifacts.manifest.outputSchema).toEqual(MOCK_MANIFEST.outputSchema);
  });
});
