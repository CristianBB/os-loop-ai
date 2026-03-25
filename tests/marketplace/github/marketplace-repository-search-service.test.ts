import { describe, it, expect } from 'vitest';
import {
  searchRepositoryIndices,
  type RepositorySearchIndex,
} from '@/lib/marketplace/github/marketplace-repository-search-service';
import type { RepositorySkillEntry } from '@/types/marketplace-repository';

function makeEntry(overrides: Partial<RepositorySkillEntry> = {}): RepositorySkillEntry {
  return {
    name: 'test-skill',
    description: 'A test skill',
    version: '1.0.0',
    author: 'test-author',
    folderPath: 'skills/test-skill',
    tags: [],
    ...overrides,
  };
}

function makeIndex(sourceId: string, entries: RepositorySkillEntry[]): RepositorySearchIndex {
  return { sourceId, sourceUrl: `https://github.com/${sourceId}`, entries };
}

describe('searchRepositoryIndices', () => {
  it('finds skills by name substring (case-insensitive)', () => {
    const indices = [
      makeIndex('src-1', [
        makeEntry({ name: 'Summarize-Text', description: 'Summarize' }),
        makeEntry({ name: 'translate-text', description: 'Translate' }),
      ]),
    ];

    const result = searchRepositoryIndices(indices, 'summarize');

    expect(result.totalCount).toBe(1);
    expect(result.results[0].name).toBe('Summarize-Text');
  });

  it('finds skills by description substring', () => {
    const indices = [
      makeIndex('src-1', [
        makeEntry({ name: 'my-skill', description: 'Generates images from text prompts' }),
      ]),
    ];

    const result = searchRepositoryIndices(indices, 'images');

    expect(result.totalCount).toBe(1);
    expect(result.results[0].name).toBe('my-skill');
  });

  it('returns empty for no match', () => {
    const indices = [
      makeIndex('src-1', [makeEntry({ name: 'abc', description: 'def' })]),
    ];

    const result = searchRepositoryIndices(indices, 'xyz');
    expect(result.totalCount).toBe(0);
    expect(result.results).toEqual([]);
  });

  it('filters by tags', () => {
    const indices = [
      makeIndex('src-1', [
        makeEntry({ name: 'skill-a', description: 'A', tags: ['text', 'ai'] }),
        makeEntry({ name: 'skill-b', description: 'B', tags: ['image'] }),
      ]),
    ];

    const result = searchRepositoryIndices(indices, '', { tags: ['text'] });

    expect(result.totalCount).toBe(1);
    expect(result.results[0].name).toBe('skill-a');
  });

  it('paginates correctly', () => {
    const entries = Array.from({ length: 5 }, (_, i) =>
      makeEntry({ name: `skill-${i}`, description: `Skill ${i}` }),
    );
    const indices = [makeIndex('src-1', entries)];

    const page1 = searchRepositoryIndices(indices, 'skill', { page: 1, pageSize: 2 });
    expect(page1.results).toHaveLength(2);
    expect(page1.totalCount).toBe(5);

    const page2 = searchRepositoryIndices(indices, 'skill', { page: 2, pageSize: 2 });
    expect(page2.results).toHaveLength(2);

    const page3 = searchRepositoryIndices(indices, 'skill', { page: 3, pageSize: 2 });
    expect(page3.results).toHaveLength(1);
  });

  it('sorts exact name matches first', () => {
    const indices = [
      makeIndex('src-1', [
        makeEntry({ name: 'summarize-text-pro', description: 'Pro summarizer' }),
        makeEntry({ name: 'summarize', description: 'Basic summarizer' }),
        makeEntry({ name: 'text-summarize-helper', description: 'A summarize helper' }),
      ]),
    ];

    const result = searchRepositoryIndices(indices, 'summarize');

    expect(result.results[0].name).toBe('summarize');
  });

  it('searches across multiple source indices', () => {
    const indices = [
      makeIndex('official', [makeEntry({ name: 'skill-a', description: 'From official' })]),
      makeIndex('custom', [makeEntry({ name: 'skill-b', description: 'From custom' })]),
    ];

    const result = searchRepositoryIndices(indices, 'skill');

    expect(result.totalCount).toBe(2);
    expect(result.results.map((r) => r.sourceId)).toContain('official');
    expect(result.results.map((r) => r.sourceId)).toContain('custom');
  });

  it('preserves source provenance in results', () => {
    const indices = [
      makeIndex('my-source', [makeEntry({ name: 'test-skill', description: 'test' })]),
    ];

    const result = searchRepositoryIndices(indices, 'test');

    expect(result.results[0].sourceId).toBe('my-source');
    expect(result.results[0].sourceUrl).toBe('https://github.com/my-source');
  });

  it('returns all entries when query is empty and no tag filter', () => {
    const indices = [
      makeIndex('src-1', [
        makeEntry({ name: 'a', description: 'A' }),
        makeEntry({ name: 'b', description: 'B' }),
      ]),
    ];

    const result = searchRepositoryIndices(indices, '');
    expect(result.totalCount).toBe(2);
  });
});
