import { describe, it, expect } from 'vitest';
import { createGitSourceAdapter } from '@/lib/marketplace/github/marketplace-git-source-adapter';
import { searchRepositoryIndices } from '@/lib/marketplace/github/marketplace-repository-search-service';
import {
  createStubGitHubHttpClient,
  MOCK_INDEX_JSON,
  MOCK_MANIFEST_JSON,
  MOCK_EXECUTION_JSON,
  MOCK_DOCS_MD,
  MOCK_CONFIG_SCHEMA_JSON,
  MOCK_REPO_API_RESPONSE,
  MOCK_MANIFEST_B_JSON,
  StubNotFoundError,
} from './github-test-helpers';

const officialUrl = 'https://github.com/os-loop-ai/marketplace';
const customUrl = 'https://github.com/acme/skills-repo';

describe('GitHub Adapter Integration', () => {
  it('full flow: list → get manifest → fetch artifacts from official repo', async () => {
    const baseRaw = 'https://raw.githubusercontent.com/os-loop-ai/marketplace/main/skills';

    const responses = new Map<string, string | object>();
    responses.set(`${baseRaw}/index.json`, MOCK_INDEX_JSON);
    responses.set(`${baseRaw}/summarize-text/manifest.json`, MOCK_MANIFEST_JSON);
    responses.set(`${baseRaw}/summarize-text/execution.json`, MOCK_EXECUTION_JSON);
    responses.set(`${baseRaw}/summarize-text/docs.md`, MOCK_DOCS_MD);
    responses.set(`${baseRaw}/summarize-text/config-schema.json`, MOCK_CONFIG_SCHEMA_JSON);
    responses.set('https://api.github.com/repos/os-loop-ai/marketplace', MOCK_REPO_API_RESPONSE);
    const httpClient = createStubGitHubHttpClient(responses);

    const adapter = createGitSourceAdapter({ httpClient });

    // Step 1: List skills
    const entries = await adapter.listSkills(officialUrl);
    expect(entries.length).toBeGreaterThan(0);

    // Step 2: Get manifest for first skill
    const slug = entries[0].name;
    const manifest = await adapter.getSkillManifest(officialUrl, slug);
    expect(manifest.capabilities).toBeDefined();

    // Step 3: Fetch full artifacts
    const artifacts = await adapter.fetchSkillArtifacts(officialUrl, slug, entries[0].version);
    expect(artifacts.name).toBe(slug);
    expect(artifacts.manifest).toBeDefined();
    expect(artifacts.steps.length).toBeGreaterThan(0);
    expect(artifacts.docs).not.toBeNull();
    expect(artifacts.executionDefinition).toBeDefined();

    // Step 4: Get metadata
    const meta = await adapter.getRepositoryMetadata(officialUrl);
    expect(meta.stars).toBe(42);
  });

  it('provenance is preserved through search service', async () => {
    const officialBaseRaw = 'https://raw.githubusercontent.com/os-loop-ai/marketplace/main/skills';
    const customBaseRaw = 'https://raw.githubusercontent.com/acme/skills-repo/main/skills';

    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${officialBaseRaw}/index.json`, MOCK_INDEX_JSON],
        [`${customBaseRaw}/index.json`, JSON.stringify([
          {
            name: 'custom-summarizer',
            description: 'A custom text summarizer',
            version: '2.0.0',
            author: 'acme',
            folderPath: 'skills/custom-summarizer',
            tags: ['text'],
          },
        ])],
      ]),
    );

    const adapter = createGitSourceAdapter({ httpClient });

    // Build indices from both repos
    const officialEntries = await adapter.listSkills(officialUrl);
    const customEntries = await adapter.listSkills(customUrl);

    const indices = [
      { sourceId: 'official', sourceUrl: officialUrl, entries: officialEntries },
      { sourceId: 'custom-1', sourceUrl: customUrl, entries: customEntries },
    ];

    // Search across both
    const result = searchRepositoryIndices(indices, 'summar');

    expect(result.totalCount).toBe(2);
    const official = result.results.find((r) => r.sourceId === 'official');
    const custom = result.results.find((r) => r.sourceId === 'custom-1');
    expect(official).toBeDefined();
    expect(official!.sourceUrl).toBe(officialUrl);
    expect(custom).toBeDefined();
    expect(custom!.sourceUrl).toBe(customUrl);
  });

  it('degrades gracefully when one repo is unreachable', async () => {
    const officialBaseRaw = 'https://raw.githubusercontent.com/os-loop-ai/marketplace/main/skills';

    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${officialBaseRaw}/index.json`, MOCK_INDEX_JSON],
        // custom repo has no entries — will fail
      ]),
    );

    const adapter = createGitSourceAdapter({ httpClient });

    // Official works
    const officialEntries = await adapter.listSkills(officialUrl);
    expect(officialEntries.length).toBeGreaterThan(0);

    // Custom fails gracefully
    let customEntries: Awaited<ReturnType<typeof adapter.listSkills>> = [];
    try {
      customEntries = await adapter.listSkills(customUrl);
    } catch {
      // Expected: unreachable repo
    }

    // Can still search with just the official entries
    const indices = [
      { sourceId: 'official', sourceUrl: officialUrl, entries: officialEntries },
    ];

    if (customEntries.length > 0) {
      indices.push({ sourceId: 'custom', sourceUrl: customUrl, entries: customEntries });
    }

    const result = searchRepositoryIndices(indices, 'text');
    expect(result.totalCount).toBeGreaterThan(0);
  });

  it('resolves artifacts without requiring package.json', async () => {
    const baseRaw = 'https://raw.githubusercontent.com/os-loop-ai/marketplace/main/skills';

    // Only manifest.json and execution.json — no package.json
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/summarize-text/manifest.json`, MOCK_MANIFEST_JSON],
        [`${baseRaw}/summarize-text/execution.json`, MOCK_EXECUTION_JSON],
      ]),
    );

    const adapter = createGitSourceAdapter({ httpClient });
    const artifacts = await adapter.fetchSkillArtifacts(officialUrl, 'summarize-text', '1.2.0');

    expect(artifacts.manifest).toBeDefined();
    expect(artifacts.steps).toHaveLength(2);
    expect(artifacts.docs).toBeNull();
    expect(artifacts.configSchema).toBeNull();
  });

  it('custom repository sources are queried the same way as official', async () => {
    const customBaseRaw = 'https://raw.githubusercontent.com/acme/skills-repo/main/skills';

    const responses = new Map<string, string | object>();
    responses.set(`${customBaseRaw}/index.json`, JSON.stringify([
      { name: 'acme-tool', description: 'Acme tool', version: '1.0.0', author: 'acme-corp', folderPath: 'skills/acme-tool', tags: ['productivity'] },
    ]));
    responses.set(`${customBaseRaw}/acme-tool/manifest.json`, JSON.stringify({
      name: 'acme-tool',
      description: 'Acme productivity tool',
      version: '1.0.0',
      author: 'acme-corp',
      capabilities: ['productivity'],
      requiredBindings: [],
      permissions: [],
      inputSchema: {},
      outputSchema: {},
      compatibilityRequirements: [],
    }));
    responses.set(`${customBaseRaw}/acme-tool/execution.json`, JSON.stringify({
      steps: [{ type: 'return', value: 'done' }],
    }));
    responses.set('https://api.github.com/repos/acme/skills-repo', { stargazers_count: 5, pushed_at: '2025-06-01T00:00:00Z' });
    const httpClient = createStubGitHubHttpClient(responses);

    const adapter = createGitSourceAdapter({ httpClient });

    const entries = await adapter.listSkills(customUrl);
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('acme-tool');

    const manifest = await adapter.getSkillManifest(customUrl, 'acme-tool');
    expect(manifest.capabilities).toEqual(['productivity']);

    const artifacts = await adapter.fetchSkillArtifacts(customUrl, 'acme-tool', '1.0.0');
    expect(artifacts.name).toBe('acme-tool');

    const meta = await adapter.getRepositoryMetadata(customUrl);
    expect(meta.stars).toBe(5);
  });
});
