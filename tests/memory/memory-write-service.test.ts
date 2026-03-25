import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { UUIDv7, IsoDateString, MemoryCandidateExtraction } from '@/types';
import type { EmbeddingProvider } from '@/types/providers';
import { AppDatabase } from '@/lib/db/database';
import { DexieMemoryEntryRepository } from '@/lib/db/repositories/memory.repository';
import { acceptAndPersistMemory } from '@/lib/memory/memory-write-service';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
let counter = 0;

function uniqueDbName(): string {
  return `test-write-svc-${Date.now()}-${++counter}`;
}

function makeId(n: number): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(n).padStart(12, '0')}` as UUIDv7;
}

const fakeEmbedder: EmbeddingProvider = {
  model: 'test',
  dimensions: 3,
  embed: async () => new Float32Array([0.1, 0.2, 0.3]),
  embedBatch: async (texts) => texts.map(() => new Float32Array([0.1, 0.2, 0.3])),
};

describe('acceptAndPersistMemory', () => {
  let db: AppDatabase;
  let repo: DexieMemoryEntryRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieMemoryEntryRepository(db.memoryEntries);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const candidate: MemoryCandidateExtraction = {
    sessionId: makeId(10),
    messageId: makeId(20),
    category: 'semantic',
    content: 'User prefers TypeScript over JavaScript',
    confidence: 0.95,
    importance: 0.8,
  };

  let idCounter = 100;
  const idGen = (): UUIDv7 => makeId(++idCounter);
  const tsGen = (): IsoDateString => ts;

  it('persists entry with correct fields', async () => {
    const entry = await acceptAndPersistMemory(
      candidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );
    expect(entry.agentId).toBe(makeId(1));
    expect(entry.category).toBe('semantic');
    expect(entry.content).toBe('User prefers TypeScript over JavaScript');
    expect(entry.confidence).toBe(0.95);
    expect(entry.importance).toBe(0.8);
    expect(entry.sensitivity).toBe('normal');
    expect(entry.tags).toEqual([]);
    expect(entry.accessCount).toBe(0);
  });

  it('embedding is generated from content', async () => {
    const entry = await acceptAndPersistMemory(
      candidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );
    expect(entry.embedding).toBeInstanceOf(Float32Array);
    expect(entry.embedding.length).toBe(3);
    expect(entry.embedding[0]).toBeCloseTo(0.1);
  });

  it('entry is retrievable after persist', async () => {
    const entry = await acceptAndPersistMemory(
      candidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );
    const retrieved = await repo.get(entry.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.content).toBe(candidate.content);
  });

  it('updates existing entry when same category has high similarity', async () => {
    // First write
    const first = await acceptAndPersistMemory(
      candidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    // Second write with same category and similar content (same embedding from fake embedder)
    const similar: MemoryCandidateExtraction = {
      sessionId: makeId(11),
      messageId: makeId(21),
      category: 'semantic',
      content: 'User prefers TypeScript over JS',
      confidence: 0.9,
      importance: 0.85,
    };

    const second = await acceptAndPersistMemory(
      similar, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    // Should reuse the same entry ID (update, not create)
    expect(second.id).toBe(first.id);
    // Content should be updated
    expect(second.content).toBe(similar.content);
    // Should have merged source refs
    expect(second.sourceRefs).toHaveLength(2);
    // Only one entry in the database
    const all = await repo.getAll();
    expect(all).toHaveLength(1);
  });

  it('creates new entry when same category but low similarity', async () => {
    // First write
    await acceptAndPersistMemory(
      candidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    // Different embedder returns orthogonal vector
    const differentEmbedder: EmbeddingProvider = {
      model: 'test',
      dimensions: 3,
      embed: async () => new Float32Array([0.9, -0.1, 0.0]),
      embedBatch: async (texts) => texts.map(() => new Float32Array([0.9, -0.1, 0.0])),
    };

    const different: MemoryCandidateExtraction = {
      sessionId: makeId(12),
      messageId: makeId(22),
      category: 'semantic',
      content: 'Something completely different',
      confidence: 0.9,
      importance: 0.8,
    };

    await acceptAndPersistMemory(
      different, makeId(1), differentEmbedder, repo, idGen, tsGen,
    );

    // Should create a second entry
    const all = await repo.getAll();
    expect(all).toHaveLength(2);
  });

  it('creates new entry when different category even with high similarity', async () => {
    // First write as 'semantic'
    await acceptAndPersistMemory(
      candidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    // Same content but different category
    const userCandidate: MemoryCandidateExtraction = {
      ...candidate,
      category: 'user',
    };

    await acceptAndPersistMemory(
      userCandidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    const all = await repo.getAll();
    expect(all).toHaveLength(2);
  });

  it('user category creates separate entries for distinct facts', async () => {
    // user category uses similarity dedup like other categories — distinct facts coexist
    const userProfile: MemoryCandidateExtraction = {
      sessionId: makeId(10),
      messageId: makeId(20),
      category: 'user',
      content: 'Name: Alice, role: engineer',
      confidence: 0.9,
      importance: 0.9,
    };

    await acceptAndPersistMemory(
      userProfile, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    // Completely different content with a different embedding
    const differentEmbedder: EmbeddingProvider = {
      model: 'test',
      dimensions: 3,
      embed: async () => new Float32Array([0.9, -0.1, 0.0]),
      embedBatch: async (texts) => texts.map(() => new Float32Array([0.9, -0.1, 0.0])),
    };

    const differentFact: MemoryCandidateExtraction = {
      sessionId: makeId(11),
      messageId: makeId(21),
      category: 'user',
      content: 'Prefers dark mode and casual communication',
      confidence: 0.95,
      importance: 0.95,
    };

    await acceptAndPersistMemory(
      differentFact, makeId(1), differentEmbedder, repo, idGen, tsGen,
    );

    // Distinct facts should create separate entries
    const all = await repo.getByCategory('user');
    expect(all).toHaveLength(2);
  });

  it('user category merges similar entries via dedup', async () => {
    // Similar user memories (same embedding) should merge, not duplicate
    const userFact: MemoryCandidateExtraction = {
      sessionId: makeId(10),
      messageId: makeId(20),
      category: 'user',
      content: 'User name is Alice',
      confidence: 0.9,
      importance: 0.9,
    };

    const first = await acceptAndPersistMemory(
      userFact, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    const updatedFact: MemoryCandidateExtraction = {
      sessionId: makeId(11),
      messageId: makeId(21),
      category: 'user',
      content: 'User is called Alice',
      confidence: 0.95,
      importance: 0.95,
    };

    const second = await acceptAndPersistMemory(
      updatedFact, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );

    // Same embedding → should merge into one entry
    expect(second.id).toBe(first.id);
    expect(second.content).toBe(updatedFact.content);
    expect(second.sourceRefs).toHaveLength(2);

    const all = await repo.getByCategory('user');
    expect(all).toHaveLength(1);
  });

  it('sourceRefs populated from candidate', async () => {
    const entry = await acceptAndPersistMemory(
      candidate, makeId(1), fakeEmbedder, repo, idGen, tsGen,
    );
    expect(entry.sourceRefs).toHaveLength(1);
    expect(entry.sourceRefs[0].sessionId).toBe(candidate.sessionId);
    expect(entry.sourceRefs[0].messageId).toBe(candidate.messageId);
    expect(entry.sourceRefs[0].extractionMethod).toBe('conversation');
    expect(entry.sourceSessionId).toBe(candidate.sessionId);
    expect(entry.sourceMessageId).toBe(candidate.messageId);
  });
});
