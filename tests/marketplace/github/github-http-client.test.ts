import { describe, it, expect, vi } from 'vitest';
import { createGitHubHttpClient, GitHubFetchError } from '@/lib/marketplace/github/github-http-client';

function stubFetch(status: number, body: string | object, headers?: Record<string, string>): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : status === 404 ? 'Not Found' : 'Error',
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
    headers: new Headers(headers),
  });
}

describe('createGitHubHttpClient', () => {
  describe('fetchJson', () => {
    it('fetches and parses JSON', async () => {
      const fetch = stubFetch(200, { name: 'test' });
      const client = createGitHubHttpClient({ fetch });
      const result = await client.fetchJson<{ name: string }>('https://api.github.com/test');
      expect(result).toEqual({ name: 'test' });
      expect(fetch).toHaveBeenCalledWith('https://api.github.com/test', expect.any(Object));
    });

    it('throws GitHubFetchError on non-2xx', async () => {
      const fetch = stubFetch(403, 'Forbidden');
      const client = createGitHubHttpClient({ fetch });
      await expect(client.fetchJson('https://api.github.com/test')).rejects.toThrow(GitHubFetchError);
    });

    it('includes status and url in error', async () => {
      const fetch = stubFetch(500, 'Server Error');
      const client = createGitHubHttpClient({ fetch });
      try {
        await client.fetchJson('https://api.github.com/test');
        expect.unreachable('Should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(GitHubFetchError);
        expect((err as GitHubFetchError).status).toBe(500);
        expect((err as GitHubFetchError).url).toBe('https://api.github.com/test');
      }
    });
  });

  describe('fetchText', () => {
    it('fetches text content', async () => {
      const fetch = stubFetch(200, '# Hello World');
      const client = createGitHubHttpClient({ fetch });
      const result = await client.fetchText('https://raw.githubusercontent.com/owner/repo/main/docs.md');
      expect(result).toBe('# Hello World');
    });

    it('throws on non-2xx', async () => {
      const fetch = stubFetch(404, 'Not Found');
      const client = createGitHubHttpClient({ fetch });
      await expect(client.fetchText('https://example.com/missing')).rejects.toThrow(GitHubFetchError);
    });
  });

  describe('fetchOptionalText', () => {
    it('returns text on 200', async () => {
      const fetch = stubFetch(200, 'content');
      const client = createGitHubHttpClient({ fetch });
      const result = await client.fetchOptionalText('https://example.com/file');
      expect(result).toBe('content');
    });

    it('returns null on 404', async () => {
      const fetch = stubFetch(404, 'Not Found');
      const client = createGitHubHttpClient({ fetch });
      const result = await client.fetchOptionalText('https://example.com/missing');
      expect(result).toBeNull();
    });

    it('throws on other errors (e.g. 500)', async () => {
      const fetch = stubFetch(500, 'Server Error');
      const client = createGitHubHttpClient({ fetch });
      await expect(client.fetchOptionalText('https://example.com/broken')).rejects.toThrow(GitHubFetchError);
    });
  });

  describe('authentication', () => {
    it('includes auth header when token provided', async () => {
      const fetch = stubFetch(200, {});
      const client = createGitHubHttpClient({ fetch, authToken: 'ghp_test123' });
      await client.fetchJson('https://api.github.com/test');
      expect(fetch).toHaveBeenCalledWith(
        'https://api.github.com/test',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer ghp_test123',
          }),
        }),
      );
    });

    it('omits auth header when no token', async () => {
      const fetch = stubFetch(200, {});
      const client = createGitHubHttpClient({ fetch });
      await client.fetchJson('https://api.github.com/test');
      const callArgs = (fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(callArgs[1].headers.Authorization).toBeUndefined();
    });
  });

  describe('timeout', () => {
    it('passes an AbortSignal with configured timeout', async () => {
      const fetch = stubFetch(200, {});
      const client = createGitHubHttpClient({ fetch, timeoutMs: 5000 });
      await client.fetchJson('https://api.github.com/test');
      const callArgs = (fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(callArgs[1].signal).toBeDefined();
    });
  });
});
