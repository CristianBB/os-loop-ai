import { describe, it, expect } from 'vitest';
import {
  resolveSkillManifest,
  resolveSkillModuleSource,
  resolveSkillDocs,
  resolveSkillUiModuleSource,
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
  MOCK_UI_MODULE_SOURCE,
  MOCK_MANIFEST_WITH_VIEWS,
  MOCK_MANIFEST_WITH_VIEWS_JSON,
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

  it('includes uiModuleSource when ui-module.js exists', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_WITH_VIEWS_JSON],
        [`${baseRaw}/module.ts`, MOCK_MODULE_SOURCE],
        [`${baseRaw}/ui-module.js`, MOCK_UI_MODULE_SOURCE],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.0.0');

    expect(artifacts.uiModuleSource).toBe(MOCK_UI_MODULE_SOURCE);
  });

  it('bundles uiModuleSource from raw ui/ source when ui-module.js is missing', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_WITH_VIEWS_JSON],
        [`${baseRaw}/module.ts`, MOCK_MODULE_SOURCE],
        [`${baseRaw}/ui/index.ts`, `export { WorkspaceListView } from './views/workspace-list-view';\nexport { WorkspaceDetailView } from './views/workspace-detail-view';`],
        [`${baseRaw}/ui/views/workspace-list-view.tsx`, `export function WorkspaceListView() { return null; }`],
        [`${baseRaw}/ui/views/workspace-detail-view.tsx`, `export function WorkspaceDetailView() { return null; }`],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.0.0');

    expect(artifacts.uiModuleSource).not.toBeNull();
    expect(artifacts.uiModuleSource).toContain('WorkspaceListView');
    expect(artifacts.uiModuleSource).toContain('WorkspaceDetailView');
  });

  it('returns null uiModuleSource when neither ui-module.js nor ui/index.ts exist', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRaw}/manifest.json`, MOCK_MANIFEST_WITH_VIEWS_JSON],
        [`${baseRaw}/module.ts`, MOCK_MODULE_SOURCE],
      ]),
    );

    const artifacts = await resolveSkillArtifacts({ httpClient }, coords, 'summarize-text', '1.0.0');

    expect(artifacts.uiModuleSource).toBeNull();
  });
});

const baseRawViews = 'https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills/skill-with-views';

describe('resolveSkillUiModuleSource', () => {
  it('returns content when ui-module.js exists', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([[`${baseRawViews}/ui-module.js`, MOCK_UI_MODULE_SOURCE]]),
    );

    const result = await resolveSkillUiModuleSource({ httpClient }, coords, 'skill-with-views');

    expect(result).toBe(MOCK_UI_MODULE_SOURCE);
  });

  it('falls back to ui-module.mjs when .js is missing', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([[`${baseRawViews}/ui-module.mjs`, MOCK_UI_MODULE_SOURCE]]),
    );

    const result = await resolveSkillUiModuleSource({ httpClient }, coords, 'skill-with-views');

    expect(result).toBe(MOCK_UI_MODULE_SOURCE);
  });

  it('returns null when no pre-built module or source exists', async () => {
    const httpClient = createStubGitHubHttpClient(new Map());

    const result = await resolveSkillUiModuleSource({ httpClient }, coords, 'skill-with-views');

    expect(result).toBeNull();
  });

  it('bundles from ui/index.ts when no pre-built module exists and manifest has views', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRawViews}/ui/index.ts`, `export { Comp } from './comp';`],
        [`${baseRawViews}/ui/comp.tsx`, `export function Comp() { return null; }`],
      ]),
    );

    const result = await resolveSkillUiModuleSource(
      { httpClient },
      coords,
      'skill-with-views',
      { views: [{ entryComponent: 'Comp' }] },
    );

    expect(result).not.toBeNull();
    expect(result).toContain('export const Comp');
  });

  it('skips fetch entirely when manifest declares no views', async () => {
    let fetchCount = 0;
    const httpClient = createStubGitHubHttpClient(new Map());
    const trackingClient = {
      ...httpClient,
      async fetchOptionalText(url: string) {
        fetchCount++;
        return httpClient.fetchOptionalText(url);
      },
    };

    const result = await resolveSkillUiModuleSource(
      { httpClient: trackingClient },
      coords,
      'skill-with-views',
      { views: [] },
    );

    expect(result).toBeNull();
    expect(fetchCount).toBe(0);
  });

  it('skips fetch when manifest has undefined views', async () => {
    let fetchCount = 0;
    const httpClient = createStubGitHubHttpClient(new Map());
    const trackingClient = {
      ...httpClient,
      async fetchOptionalText(url: string) {
        fetchCount++;
        return httpClient.fetchOptionalText(url);
      },
    };

    const result = await resolveSkillUiModuleSource(
      { httpClient: trackingClient },
      coords,
      'skill-with-views',
      { views: undefined },
    );

    expect(result).toBeNull();
    expect(fetchCount).toBe(0);
  });

  it('uses knownFiles to skip extension probing (no 404s)', async () => {
    const fetchedUrls: string[] = [];
    const httpClient = createStubGitHubHttpClient(
      new Map([
        [`${baseRawViews}/ui/index.ts`, `export { Comp } from './comp';`],
        [`${baseRawViews}/ui/comp.tsx`, `export function Comp() { return null; }`],
      ]),
    );
    const trackingClient = {
      ...httpClient,
      async fetchOptionalText(url: string) {
        fetchedUrls.push(url);
        return httpClient.fetchOptionalText(url);
      },
    };

    const knownFiles = new Set(['ui/index.ts', 'ui/comp.tsx']);
    const result = await resolveSkillUiModuleSource(
      { httpClient: trackingClient },
      coords,
      'skill-with-views',
      { views: [{ entryComponent: 'Comp' }] },
      knownFiles,
    );

    expect(result).not.toBeNull();
    expect(result).toContain('export const Comp');
    // Only files that exist should be fetched — no extension probing 404s
    for (const url of fetchedUrls) {
      expect(url).toMatch(/\.(ts|tsx)$/);
    }
    // No 404-causing URLs like ui/comp (without extension), ui/comp.ts, etc.
    expect(fetchedUrls.some(u => u.endsWith('/ui/comp') || u.endsWith('/ui/comp.ts'))).toBe(false);
  });
});
