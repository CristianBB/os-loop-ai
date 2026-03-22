import { describe, it, expect } from 'vitest';
import type {
  MemoryEntry,
  MemorySearchQuery,
  UUIDv7,
  IsoDateString,
  MemoryCategory,
} from '@/types';
import type { EmbeddingProvider } from '@/types/providers';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';
import { rankBySimilarity } from '@/lib/memory/vector-math';
import { searchMemories, type VectorSearchClient } from '@/lib/memory/memory-search-service';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;

function makeId(n: number): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(n).padStart(12, '0')}` as UUIDv7;
}

function makeEntry(
  n: number,
  overrides: Partial<MemoryEntry> = {},
): MemoryEntry {
  return {
    id: makeId(n),
    agentId: makeId(100),
    title: null,
    category: 'semantic',
    content: `Memory content ${n}`,
    embedding: new Float32Array([n * 0.1, n * 0.2, n * 0.3]),
    confidence: 0.9,
    importance: 0.8,
    sensitivity: 'normal',
    sourceSessionId: null,
    sourceMessageId: null,
    sourceRefs: [],
    tags: [],
    accessCount: 0,
    lastAccessedAt: null,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function createFakeEmbedder(vector: Float32Array): EmbeddingProvider {
  return {
    model: 'test',
    dimensions: vector.length,
    embed: async () => vector,
    embedBatch: async (texts) => texts.map(() => vector),
  };
}

function createFakeVectorClient(): VectorSearchClient {
  return {
    search: async (query, candidates, limit) => {
      const vectors = candidates.map((c) => c.vector);
      const ranked = rankBySimilarity(query, vectors, limit);
      return ranked.map((r) => ({
        id: candidates[r.index].id,
        score: r.score,
      }));
    },
  };
}

function createFakeRepo(entries: MemoryEntry[]): MemoryEntryRepository {
  return {
    get: async (id) => entries.find((e) => e.id === id),
    getAll: async () => entries,
    put: async (e) => e.id,
    bulkPut: async (es) => es.map((e) => e.id),
    delete: async () => {},
    count: async () => entries.length,
    clear: async () => {},
    getByCategory: async (cat) => entries.filter((e) => e.category === cat),
    getByTags: async (tag) => entries.filter((e) => e.tags.includes(tag)),
    getBySourceSession: async (sid) => entries.filter((e) => e.sourceSessionId === sid),
    getAllEmbeddings: async () => entries.map((e) => ({ id: e.id, embedding: e.embedding })),
    recordAccess: async () => {},
  };
}

describe('searchMemories', () => {
  const queryVector = new Float32Array([1, 0, 0]);
  const embeddingProvider = createFakeEmbedder(queryVector);
  const vectorClient = createFakeVectorClient();

  it('returns empty result when no memories exist', async () => {
    const repo = createFakeRepo([]);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: 10,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries).toEqual([]);
    expect(result.scores).toEqual([]);
  });

  it('embeds query text when query.embedding is null', async () => {
    const entry = makeEntry(1, { embedding: new Float32Array([1, 0, 0]) });
    const repo = createFakeRepo([entry]);
    let embedCalled = false;
    const trackedEmbedder: EmbeddingProvider = {
      ...embeddingProvider,
      embed: async (text) => {
        embedCalled = true;
        return queryVector;
      },
    };
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: 10,
    };
    await searchMemories(query, trackedEmbedder, repo, vectorClient);
    expect(embedCalled).toBe(true);
  });

  it('uses provided embedding when query.embedding is not null', async () => {
    const entry = makeEntry(1, { embedding: new Float32Array([1, 0, 0]) });
    const repo = createFakeRepo([entry]);
    let embedCalled = false;
    const trackedEmbedder: EmbeddingProvider = {
      ...embeddingProvider,
      embed: async () => {
        embedCalled = true;
        return queryVector;
      },
    };
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: new Float32Array([1, 0, 0]),
      categories: null,
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: 10,
    };
    await searchMemories(query, trackedEmbedder, repo, vectorClient);
    expect(embedCalled).toBe(false);
  });

  it('returns entries sorted by descending similarity score', async () => {
    const entries = [
      makeEntry(1, { embedding: new Float32Array([0, 1, 0]) }),     // orthogonal → 0
      makeEntry(2, { embedding: new Float32Array([1, 0, 0]) }),     // identical → 1
      makeEntry(3, { embedding: new Float32Array([0.5, 0.5, 0]) }), // partial
    ];
    const repo = createFakeRepo(entries);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: 10,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries[0].id).toBe(makeId(2));
    expect(result.scores[0]).toBeCloseTo(1.0, 3);
    expect(result.entries[2].id).toBe(makeId(1));
  });

  it('filters by categories when specified', async () => {
    const entries = [
      makeEntry(1, { category: 'episodic', embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { category: 'semantic', embedding: new Float32Array([1, 0, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: ['episodic'],
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: 10,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].category).toBe('episodic');
  });

  it('filters by minConfidence', async () => {
    const entries = [
      makeEntry(1, { confidence: 0.3, embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { confidence: 0.9, embedding: new Float32Array([1, 0, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: 0.5,
      minImportance: null,
      tags: null,
      limit: 10,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].confidence).toBe(0.9);
  });

  it('filters by minImportance', async () => {
    const entries = [
      makeEntry(1, { importance: 0.2, embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { importance: 0.8, embedding: new Float32Array([1, 0, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: null,
      minImportance: 0.5,
      tags: null,
      limit: 10,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].importance).toBe(0.8);
  });

  it('filters by tags', async () => {
    const entries = [
      makeEntry(1, { tags: ['typescript'], embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { tags: ['python'], embedding: new Float32Array([1, 0, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: null,
      minImportance: null,
      tags: ['typescript'],
      limit: 10,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].tags).toContain('typescript');
  });

  it('respects limit parameter', async () => {
    const entries = [
      makeEntry(1, { embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { embedding: new Float32Array([0.9, 0.1, 0]) }),
      makeEntry(3, { embedding: new Float32Array([0.8, 0.2, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: 2,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries).toHaveLength(2);
    expect(result.scores).toHaveLength(2);
  });

  it('scores array aligns with entries by index', async () => {
    const entries = [
      makeEntry(1, { embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { embedding: new Float32Array([0, 1, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const query: MemorySearchQuery = {
      text: 'test',
      embedding: null,
      categories: null,
      minConfidence: null,
      minImportance: null,
      tags: null,
      limit: 10,
    };
    const result = await searchMemories(query, embeddingProvider, repo, vectorClient);
    expect(result.entries.length).toBe(result.scores.length);
    // First result should be the most similar
    expect(result.scores[0]).toBeGreaterThanOrEqual(result.scores[1]);
  });
});
