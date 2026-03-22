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
