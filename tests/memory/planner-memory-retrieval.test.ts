import { describe, it, expect } from 'vitest';
import type { MemoryEntry, UUIDv7, IsoDateString } from '@/types';
import type { EmbeddingProvider } from '@/types/providers';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';
import type { VectorSearchClient } from '@/lib/memory/memory-search-service';
import { rankBySimilarity } from '@/lib/memory/vector-math';
import {
  retrieveMemoriesForPlanner,
  type PlannerMemoryConfig,
} from '@/lib/memory/planner-memory-retrieval';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;

function makeId(n: number): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(n).padStart(12, '0')}` as UUIDv7;
}

function makeEntry(n: number, overrides: Partial<MemoryEntry> = {}): MemoryEntry {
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

const queryVector = new Float32Array([1, 0, 0]);

function createFakeEmbedder(): EmbeddingProvider {
  return {
    model: 'test',
    dimensions: 3,
    embed: async () => queryVector,
    embedBatch: async (texts) => texts.map(() => queryVector),
  };
}

function createFakeVectorClient(): VectorSearchClient {
  return {
    search: async (query, candidates, limit) => {
      const vectors = candidates.map((c) => c.vector);
      const ranked = rankBySimilarity(query, vectors, limit);
      return ranked.map((r) => ({ id: candidates[r.index].id, score: r.score }));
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

const defaultConfig: PlannerMemoryConfig = {
  maxMemories: 10,
  maxTokenBudget: 2000,
  minScore: 0.0,
  categories: null,
};

describe('retrieveMemoriesForPlanner', () => {
  const embeddingProvider = createFakeEmbedder();
  const vectorClient = createFakeVectorClient();

  it('returns empty array when no memories match', async () => {
    const repo = createFakeRepo([]);
    const result = await retrieveMemoriesForPlanner(
      'test', defaultConfig, embeddingProvider, repo, vectorClient,
    );
    expect(result).toEqual([]);
  });

  it('returns memories sorted by score descending', async () => {
    const entries = [
      makeEntry(1, { embedding: new Float32Array([0, 1, 0]) }),
      makeEntry(2, { embedding: new Float32Array([1, 0, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const result = await retrieveMemoriesForPlanner(
      'test', defaultConfig, embeddingProvider, repo, vectorClient,
    );
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it('filters below minScore', async () => {
    const entries = [
      makeEntry(1, { embedding: new Float32Array([0, 1, 0]) }),     // score ≈ 0
      makeEntry(2, { embedding: new Float32Array([1, 0, 0]) }),     // score ≈ 1
    ];
    const repo = createFakeRepo(entries);
    const config = { ...defaultConfig, minScore: 0.5 };
    const result = await retrieveMemoriesForPlanner(
      'test', config, embeddingProvider, repo, vectorClient,
    );
    expect(result).toHaveLength(1);
    expect(result[0].score).toBeGreaterThanOrEqual(0.5);
  });

  it('respects maxMemories', async () => {
    const entries = [
      makeEntry(1, { embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { embedding: new Float32Array([0.9, 0.1, 0]) }),
      makeEntry(3, { embedding: new Float32Array([0.8, 0.2, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const config = { ...defaultConfig, maxMemories: 2 };
    const result = await retrieveMemoriesForPlanner(
      'test', config, embeddingProvider, repo, vectorClient,
    );
    expect(result).toHaveLength(2);
  });

  it('stops at token budget', async () => {
    const entries = [
      makeEntry(1, { content: 'x'.repeat(100), embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { content: 'y'.repeat(100), embedding: new Float32Array([0.9, 0.1, 0]) }),
      makeEntry(3, { content: 'z'.repeat(100), embedding: new Float32Array([0.8, 0.2, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    // Budget for ~2 entries (100 chars / 4 ≈ 25 tokens each, budget = 50)
    const config = { ...defaultConfig, maxTokenBudget: 50 };
    const result = await retrieveMemoriesForPlanner(
      'test', config, embeddingProvider, repo, vectorClient,
    );
    expect(result).toHaveLength(2);
  });

  it('uses custom tokenEstimator when provided', async () => {
    const entries = [
      makeEntry(1, { content: 'short', embedding: new Float32Array([1, 0, 0]) }),
      makeEntry(2, { content: 'also short', embedding: new Float32Array([0.9, 0.1, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    // Each entry costs 1000 tokens
    const config = { ...defaultConfig, maxTokenBudget: 1500 };
    const result = await retrieveMemoriesForPlanner(
      'test', config, embeddingProvider, repo, vectorClient,
      () => 1000,
    );
    expect(result).toHaveLength(1);
  });

  it('output matches PlannerContext.retrievedMemories shape', async () => {
    const entries = [
      makeEntry(1, { category: 'user', embedding: new Float32Array([1, 0, 0]) }),
    ];
    const repo = createFakeRepo(entries);
    const result = await retrieveMemoriesForPlanner(
      'test', defaultConfig, embeddingProvider, repo, vectorClient,
    );
    expect(result[0]).toHaveProperty('content');
    expect(result[0]).toHaveProperty('category');
    expect(result[0]).toHaveProperty('score');
    expect(result[0].category).toBe('user');
    expect(typeof result[0].score).toBe('number');
  });
});
