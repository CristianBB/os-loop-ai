import { describe, it, expect } from 'vitest';
import {
  resolveSkillManifest,
  resolveSkillExecution,
  resolveSkillDocs,
  resolveSkillArtifacts,
} from '@/lib/marketplace/github/marketplace-skill-manifest-resolver';
import type { GitHubRepoCoordinates } from '@/lib/marketplace/github/github-url-parser';
import {
  createStubGitHubHttpClient,
  MOCK_MANIFEST_JSON,
  MOCK_EXECUTION_JSON,
  MOCK_DOCS_MD,
  MOCK_CONFIG_SCHEMA_JSON,
  MOCK_MANIFEST,
} from './github-test-helpers';

const coords: GitHubRepoCoordinates = {
  owner: 'os-loop-ai',
  repo: 'marketplace',
  branch: 'main',
  skillsDirectory: 'skills',
};

const baseRaw = 'https://raw.githubusercontent.com/os-loop-ai/marketplace/main/skills/summarize-text';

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

describe('resolveSkillExecution', () => {
  it('fetches and parses execution.json steps', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([[`${baseRaw}/execution.json`, MOCK_EXECUTION_JSON]]),
    );

    const steps = await resolveSkillExecution({ httpClient }, coords, 'summarize-text');

    expect(steps).toHaveLength(2);
    expect(steps[0].type).toBe('llm_call');
    expect(steps[1].type).toBe('return');
  });

  it('returns fallback return step when execution.json is missing', async () => {
    const httpClient = createStubGitHubHttpClient(new Map());

    const steps = await resolveSkillExecution({ httpClient }, coords, 'summarize-text');

    expect(steps).toHaveLength(1);
    expect(steps[0].type).toBe('return');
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
        [`${baseRaw}/execution.json`, MOCK_EXECUTION_JSON],
        [`${baseRaw}/docs.md`, MOCK_DOCS_MD],
        [`${baseRaw}/config-schema.json`, MOCK_CONFIG_SCHEMA_JSON],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.2.0');

    expect(artifacts.name).toBe('summarize-text');
    expect(artifacts.description).toBe('Summarizes long text into key points');
    expect(artifacts.version).toBe('1.2.0');
    expect(artifacts.author).toBe('os-loop-ai');
    expect(artifacts.manifest.capabilities).toEqual(['text-summarization']);
    expect(artifacts.steps).toHaveLength(2);
    expect(artifacts.docs).toBe(MOCK_DOCS_MD);
    expect(artifacts.configSchema).toEqual({ type: 'object', properties: { maxLength: { type: 'number', default: 200 } } });
    expect(artifacts.executionDefinition).toEqual({ steps: artifacts.steps });
  });

  it('works without optional artifacts (execution, docs, config)', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_JSON],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.2.0');

    expect(artifacts.name).toBe('summarize-text');
    expect(artifacts.manifest).toBeDefined();
    expect(artifacts.steps).toHaveLength(1);
    expect(artifacts.steps[0].type).toBe('return');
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
    // Explicit test: no package.json in the responses, should work fine
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_JSON],
        [`${baseRaw}/execution.json`, MOCK_EXECUTION_JSON],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.2.0');
    expect(artifacts.manifest).toBeDefined();
    expect(artifacts.steps).toHaveLength(2);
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
