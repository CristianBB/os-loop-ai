export class GitHubFetchError extends Error {
  constructor(
    public readonly url: string,
    public readonly status: number,
    public readonly statusText: string,
  ) {
    super(`GitHub fetch failed: ${status} ${statusText} for ${url}`);
    this.name = 'GitHubFetchError';
  }
}

export interface GitHubHttpClient {
  fetchJson<T>(url: string): Promise<T>;
  fetchText(url: string): Promise<string>;
  fetchOptionalText(url: string): Promise<string | null>;
}

export interface GitHubHttpClientOptions {
  authToken?: string | null;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

export function createGitHubHttpClient(
  options: GitHubHttpClientOptions = {},
): GitHubHttpClient {
  const fetchFn = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;

  function buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (options.authToken) {
      headers.Authorization = `Bearer ${options.authToken}`;
    }
    return headers;
  }

  function buildInit(): RequestInit {
    const init: RequestInit = {
      headers: buildHeaders(),
      signal: AbortSignal.timeout(timeoutMs),
    };
    return init;
  }

  async function doFetch(url: string): Promise<Response> {
    const response = await fetchFn(url, buildInit());
    return response;
  }

  return {
    async fetchJson<T>(url: string): Promise<T> {
      const response = await doFetch(url);
      if (!response.ok) {
        throw new GitHubFetchError(url, response.status, response.statusText);
      }
      const text = await response.text();
      return JSON.parse(text) as T;
    },

    async fetchText(url: string): Promise<string> {
      const response = await doFetch(url);
      if (!response.ok) {
        throw new GitHubFetchError(url, response.status, response.statusText);
      }
      return response.text();
    },

    async fetchOptionalText(url: string): Promise<string | null> {
      const response = await doFetch(url);
      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        throw new GitHubFetchError(url, response.status, response.statusText);
      }
      return response.text();
    },
  };
}
