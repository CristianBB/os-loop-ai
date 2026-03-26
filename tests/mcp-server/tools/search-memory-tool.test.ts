import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSearchMemoryTool } from '@/lib/mcp-server/tools/search-memory-tool';
import { makeMockMemorySearch, resetMcpServerIdCounter } from '../mcp-server-test-helpers';

describe('createSearchMemoryTool', () => {
  beforeEach(() => {
    resetMcpServerIdCounter();
  });

  it('returns tool with correct name and schema', () => {
    const tool = createSearchMemoryTool({ search: makeMockMemorySearch() });
    expect(tool.name).toBe('osloop.search_memory');
    expect(tool.inputSchema.properties).toHaveProperty('query');
  });

  it('calls search with query and returns results', async () => {
    const search = makeMockMemorySearch();
    const tool = createSearchMemoryTool({ search });

    const result = await tool.handler({ query: 'dark mode preference' });

    expect(search).toHaveBeenCalledWith('dark mode preference', {
      categories: undefined,
      tags: undefined,
      limit: undefined,
    });
    expect(result.content).toHaveLength(1);
    expect(result.content[0].type).toBe('text');
    expect(result.isError).toBeUndefined();

    const parsed = JSON.parse(result.content[0].text!);
    expect(parsed.results).toHaveLength(1);
    expect(parsed.results[0].content).toBe('User prefers dark mode');
    expect(parsed.scores).toEqual([0.92]);
  });

  it('passes categories, tags, and limit to search', async () => {
    const search = makeMockMemorySearch();
    const tool = createSearchMemoryTool({ search });

    await tool.handler({
      query: 'test',
      categories: ['episodic', 'semantic'],
      tags: ['pref'],
      limit: 5,
    });

    expect(search).toHaveBeenCalledWith('test', {
      categories: ['episodic', 'semantic'],
      tags: ['pref'],
      limit: 5,
    });
  });

  it('strips embedding fields from results', async () => {
    const searchWithEmbedding = vi.fn().mockResolvedValue({
      results: [
        {
          id: 'mem-1',
          category: 'episodic',
          content: 'Test memory',
          confidence: 0.9,
          importance: 0.7,
          tags: [],
          createdAt: '2025-06-01T00:00:00.000Z',
          embedding: new Float32Array([0.1, 0.2, 0.3]),
        },
      ],
      scores: [0.85],
    });

    const tool = createSearchMemoryTool({ search: searchWithEmbedding });
    const result = await tool.handler({ query: 'test' });
    const parsed = JSON.parse(result.content[0].text!);

    expect(parsed.results[0]).not.toHaveProperty('embedding');
  });

  it('returns error content when search fails', async () => {
    const search = vi.fn().mockRejectedValue(new Error('Search failed'));
    const tool = createSearchMemoryTool({ search });

    const result = await tool.handler({ query: 'test' });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Search failed');
  });
});
