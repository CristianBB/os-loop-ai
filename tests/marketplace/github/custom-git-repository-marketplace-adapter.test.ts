import { describe, it, expect, vi } from 'vitest';
import { createCustomGitRepositoryMarketplaceAdapter } from '@/lib/marketplace/github/custom-git-repository-marketplace-adapter';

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

describe('createCustomGitRepositoryMarketplaceAdapter', () => {
  it('creates a valid MarketplaceRepositoryAdapter', () => {
    const adapter = createCustomGitRepositoryMarketplaceAdapter({ fetch: stubFetch([]) });

    expect(typeof adapter.listSkills).toBe('function');
    expect(typeof adapter.getSkillManifest).toBe('function');
    expect(typeof adapter.getSkillExecution).toBe('function');
    expect(typeof adapter.getSkillDocs).toBe('function');
    expect(typeof adapter.fetchSkillArtifacts).toBe('function');
    expect(typeof adapter.getRepositoryMetadata).toBe('function');
    expect(typeof adapter.getSkillVersion).toBe('function');
  });

  it('works with arbitrary GitHub URLs', async () => {
    const indexJson = [
      { name: 'custom-skill', description: 'Custom', version: '2.0.0', author: 'acme', folderPath: 'skills/custom-skill', tags: ['custom'] },
    ];
    const fetch = stubFetch(indexJson);
    const adapter = createCustomGitRepositoryMarketplaceAdapter({ fetch });

    const entries = await adapter.listSkills('https://github.com/acme/my-skills');

    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('custom-skill');
  });

  it('passes auth token through to HTTP client', async () => {
    const fetch = stubFetch([]);
    const adapter = createCustomGitRepositoryMarketplaceAdapter({
      fetch,
      authToken: 'ghp_custom456',
    });

    await adapter.listSkills('https://github.com/acme/private-skills');

    const callArgs = fetch.mock.calls[0];
    expect(callArgs[1].headers.Authorization).toBe('Bearer ghp_custom456');
  });
});
