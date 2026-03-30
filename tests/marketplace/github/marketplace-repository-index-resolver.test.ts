import { describe, it, expect } from 'vitest';
import { resolveRepositoryIndex } from '@/lib/marketplace/github/marketplace-repository-index-resolver';
import type { GitHubRepoCoordinates } from '@/lib/marketplace/github/github-url-parser';
import {
  createStubGitHubHttpClient,
  MOCK_INDEX_JSON,
  MOCK_CONTENTS_API_RESPONSE,
  MOCK_MANIFEST_JSON,
  MOCK_MANIFEST_B_JSON,
} from './github-test-helpers';

const coords: GitHubRepoCoordinates = {
  owner: 'CristianBB',
  repo: 'os-loop-skills',
  branch: 'main',
  skillsDirectory: 'skills',
};

describe('resolveRepositoryIndex', () => {
  it('returns entries from index.json when it exists (fast path)', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        ['https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills/index.json', MOCK_INDEX_JSON],
      ]),
    );

    const entries = await resolveRepositoryIndex({ httpClient }, coords);

    expect(entries).toHaveLength(2);
    expect(entries[0].name).toBe('summarize-text');
    expect(entries[0].folderPath).toBe('skills/summarize-text');
    expect(entries[1].name).toBe('translate-text');
  });

  it('falls back to Contents API when index.json is missing', async () => {
    const responses = new Map<string, string | object>();
    // No index.json entry — stub will return null via fetchOptionalText
    responses.set('https://api.github.com/repos/CristianBB/os-loop-skills/contents/skills?ref=main', MOCK_CONTENTS_API_RESPONSE);
    responses.set('https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills/summarize-text/manifest.json', MOCK_MANIFEST_JSON);
    responses.set('https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills/translate-text/manifest.json', MOCK_MANIFEST_B_JSON);
    const httpClient = createStubGitHubHttpClient(responses);

    const entries = await resolveRepositoryIndex({ httpClient }, coords);

    expect(entries).toHaveLength(2);
    expect(entries[0].name).toBe('summarize-text');
    expect(entries[0].folderPath).toBe('skills/summarize-text');
    expect(entries[0].version).toBe('1.2.0');
    expect(entries[1].name).toBe('translate-text');
  });

  it('skips non-directory entries in Contents API fallback', async () => {
    const responses = new Map<string, string | object>();
    responses.set('https://api.github.com/repos/CristianBB/os-loop-skills/contents/skills?ref=main', [
      { name: 'summarize-text', type: 'dir', path: 'skills/summarize-text' },
      { name: 'README.md', type: 'file', path: 'skills/README.md' },
    ]);
    responses.set('https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills/summarize-text/manifest.json', MOCK_MANIFEST_JSON);
    const httpClient = createStubGitHubHttpClient(responses);

    const entries = await resolveRepositoryIndex({ httpClient }, coords);
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('summarize-text');
  });

  it('returns empty array for empty skills directory', async () => {
    const httpClient = createStubGitHubHttpClient(
      new Map([
        ['https://api.github.com/repos/CristianBB/os-loop-skills/contents/skills?ref=main', []],
      ]),
    );

    const entries = await resolveRepositoryIndex({ httpClient }, coords);
    expect(entries).toEqual([]);
  });

  it('throws when repository is unreachable', async () => {
    const httpClient = createStubGitHubHttpClient(new Map());

    await expect(resolveRepositoryIndex({ httpClient }, coords)).rejects.toThrow();
  });

  it('skips skill folders whose manifest.json fails to fetch', async () => {
    const responses = new Map<string, string | object>();
    responses.set('https://api.github.com/repos/CristianBB/os-loop-skills/contents/skills?ref=main', [
      { name: 'good-skill', type: 'dir', path: 'skills/good-skill' },
      { name: 'bad-skill', type: 'dir', path: 'skills/bad-skill' },
    ]);
    responses.set('https://raw.githubusercontent.com/CristianBB/os-loop-skills/main/skills/good-skill/manifest.json', MOCK_MANIFEST_JSON);
    // bad-skill has no manifest — will 404
    const httpClient = createStubGitHubHttpClient(responses);

    const entries = await resolveRepositoryIndex({ httpClient }, coords);
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('summarize-text');
  });

  it('works with custom skills directory', async () => {
    const customCoords: GitHubRepoCoordinates = {
      owner: 'acme',
      repo: 'custom',
      branch: 'develop',
      skillsDirectory: 'my-skills',
    };

    const httpClient = createStubGitHubHttpClient(
      new Map([
        ['https://raw.githubusercontent.com/acme/custom/develop/my-skills/index.json', MOCK_INDEX_JSON],
      ]),
    );

    const entries = await resolveRepositoryIndex({ httpClient }, customCoords);
    expect(entries).toHaveLength(2);
  });
});
