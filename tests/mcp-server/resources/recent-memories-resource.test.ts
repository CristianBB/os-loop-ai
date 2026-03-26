import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRecentMemoriesResource } from '@/lib/mcp-server/resources/recent-memories-resource';
import { makeMockMemorySearch, resetMcpServerIdCounter } from '../mcp-server-test-helpers';

describe('createRecentMemoriesResource', () => {
  beforeEach(() => {
    resetMcpServerIdCounter();
  });

  it('has correct URI and metadata', () => {
    const resource = createRecentMemoriesResource({ search: makeMockMemorySearch() });
    expect(resource.uri).toBe('memory://recent');
    expect(resource.mimeType).toBe('application/json');
  });

  it('returns recent memories as JSON', async () => {
    const search = makeMockMemorySearch();
    const resource = createRecentMemoriesResource({ search });

    const result = await resource.handler();

    expect(search).toHaveBeenCalledWith('', { limit: 20 });
    expect(result.contents).toHaveLength(1);
    expect(result.contents[0].uri).toBe('memory://recent');

    const parsed = JSON.parse(result.contents[0].text);
    expect(parsed.results).toHaveLength(1);
    expect(parsed.results[0].content).toBe('User prefers dark mode');
  });

  it('strips embedding fields from results', async () => {
    const search = vi.fn().mockResolvedValue({
      results: [
        {
          id: 'mem-1',
          category: 'episodic',
          content: 'Test',
          confidence: 0.9,
          importance: 0.7,
          tags: [],
          createdAt: '2025-06-01T00:00:00.000Z',
          embedding: new Float32Array([0.1, 0.2]),
        },
      ],
      scores: [0.9],
    });

    const resource = createRecentMemoriesResource({ search });
    const result = await resource.handler();
    const parsed = JSON.parse(result.contents[0].text);

    expect(parsed.results[0]).not.toHaveProperty('embedding');
  });
});
