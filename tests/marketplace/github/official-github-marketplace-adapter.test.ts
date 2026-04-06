import { describe, it, expect, vi } from 'vitest';
import { createOfficialGitHubMarketplaceAdapter } from '@/lib/marketplace/github/official-github-marketplace-adapter';

function stubFetch(body: object) {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: 'OK',
    text: async () => JSON.stringify(body),
    json: async () => body,
    headers: new Headers(),
  });
}

describe('createOfficialGitHubMarketplaceAdapter', () => {
  it('creates a valid MarketplaceRepositoryAdapter', () => {
    const adapter = createOfficialGitHubMarketplaceAdapter({
      fetch: stubFetch([]),
    });

    expect(typeof adapter.listSkills).toBe('function');
    expect(typeof adapter.getSkillManifest).toBe('function');
    expect(typeof adapter.getSkillExecution).toBe('function');
    expect(typeof adapter.getSkillDocs).toBe('function');
    expect(typeof adapter.fetchSkillArtifacts).toBe('function');
    expect(typeof adapter.getRepositoryMetadata).toBe('function');
    expect(typeof adapter.getSkillVersion).toBe('function');
  });

  it('can list skills from the official repository', async () => {
    const indexJson = [
      { name: 'skill-a', description: 'A', version: '1.0.0', author: 'team', folderPath: 'skills/skill-a', tags: [] },
    ];
    const fetch = stubFetch(indexJson);
    const adapter = createOfficialGitHubMarketplaceAdapter({ fetch });

    const entries = await adapter.listSkills('https://github.com/CristianBB/os-loop-skills');

    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('skill-a');
    expect(fetch).toHaveBeenCalled();
  });

  it('passes auth token through to HTTP client', async () => {
    const fetch = stubFetch([]);
    const adapter = createOfficialGitHubMarketplaceAdapter({
      fetch,
      authToken: 'ghp_token123',
    });

    await adapter.listSkills('https://github.com/CristianBB/os-loop-skills');

    const callArgs = fetch.mock.calls[0];
    expect(callArgs[1].headers.Authorization).toBe('Bearer ghp_token123');
  });
});
