import { describe, it, expect, vi } from 'vitest';
import {
  createMemorySearchHandler,
  MEMORY_SEARCH_MANIFEST,
} from '@/lib/tools/handlers/runtime/memory-search';
import { validateAgainstSchema } from '@/lib/tools/validate-schema';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
  policySet: null,
};

describe('memory_search tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(MEMORY_SEARCH_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions', () => {
    expect(MEMORY_SEARCH_MANIFEST.permissions).toHaveLength(0);
    expect(MEMORY_SEARCH_MANIFEST.networkRequirements).toHaveLength(0);
  });

  it('returns empty results when no memories match', async () => {
    const handler = createMemorySearchHandler({
      search: async () => ({ results: [], scores: [] }),
    });
    const result = (await handler.execute({ query: 'anything' }, context)) as {
      results: unknown[];
      scores: number[];
    };
    expect(result.results).toEqual([]);
    expect(result.scores).toEqual([]);
  });

  it('returns matching memories with scores', async () => {
    const mockResults = {
      results: [
        {
          id: 'mem-1',
          category: 'episodic',
          content: 'User prefers dark mode',
          confidence: 0.9,
          importance: 0.8,
          tags: ['preference'],
          createdAt: '2025-01-01T00:00:00.000Z',
        },
      ],
      scores: [0.95],
    };
    const handler = createMemorySearchHandler({
      search: async () => mockResults,
    });
    const result = (await handler.execute({ query: 'dark mode' }, context)) as typeof mockResults;
    expect(result.results).toHaveLength(1);
    expect(result.results[0].content).toBe('User prefers dark mode');
    expect(result.scores[0]).toBe(0.95);
  });

  it('passes categories, tags, and limit to the search function', async () => {
    const searchFn = vi.fn().mockResolvedValue({ results: [], scores: [] });
    const handler = createMemorySearchHandler({ search: searchFn });

    await handler.execute(
      {
        query: 'test query',
        categories: ['episodic', 'semantic'],
        tags: ['important'],
        limit: 5,
      },
      context,
    );

    expect(searchFn).toHaveBeenCalledWith('test query', {
      categories: ['episodic', 'semantic'],
      tags: ['important'],
      limit: 5,
    });
  });

  it('passes undefined for optional params when not provided', async () => {
    const searchFn = vi.fn().mockResolvedValue({ results: [], scores: [] });
    const handler = createMemorySearchHandler({ search: searchFn });

    await handler.execute({ query: 'test' }, context);

    expect(searchFn).toHaveBeenCalledWith('test', {
      categories: undefined,
      tags: undefined,
      limit: undefined,
    });
  });

  it('output validates against outputSchema with results', async () => {
    const handler = createMemorySearchHandler({
      search: async () => ({
        results: [
          {
            id: 'mem-1',
            category: 'semantic',
            content: 'TypeScript is a typed superset of JavaScript',
            confidence: 0.85,
            importance: 0.6,
            tags: ['technical'],
            createdAt: '2025-03-01T12:00:00.000Z',
          },
        ],
        scores: [0.88],
      }),
    });
    const result = await handler.execute({ query: 'typescript' }, context);
    const validation = validateAgainstSchema(result, MEMORY_SEARCH_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });

  it('output validates against outputSchema when empty', async () => {
    const handler = createMemorySearchHandler({
      search: async () => ({ results: [], scores: [] }),
    });
    const result = await handler.execute({ query: 'nothing' }, context);
    const validation = validateAgainstSchema(result, MEMORY_SEARCH_MANIFEST.outputSchema);
    expect(validation.valid).toBe(true);
  });
});
