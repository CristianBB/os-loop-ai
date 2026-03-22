import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId, isFloat32Array } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieMemoryEntryRepository } from '@/lib/db/repositories/memory.repository';
import type { MemoryEntry, IsoDateString } from '@/types';

describe('DexieMemoryEntryRepository', () => {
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

  const entry: MemoryEntry = {
    id: makeId(1),
    agentId: makeId(100),
    title: null,
    category: 'episodic',
    content: 'User asked about testing',
    embedding: new Float32Array([0.1, 0.2, 0.3]),
    confidence: 0.9,
    importance: 0.8,
    sensitivity: 'normal',
    sourceSessionId: makeId(10),
    sourceMessageId: null,
    sourceRefs: [],
    tags: ['testing', 'vitest'],
    accessCount: 0,
    lastAccessedAt: null,
    createdAt: ts,
    updatedAt: ts,
  };

  it('persists and retrieves a memory entry with Float32Array embedding', async () => {
    await repo.put(entry);
    const result = await repo.get(entry.id);
    expect(result).toBeDefined();
    expect(isFloat32Array(result!.embedding)).toBe(true);
    expect(result!.embedding.length).toBe(3);
    expect(result!.embedding[0]).toBeCloseTo(0.1);
  });

  it('getByCategory filters correctly', async () => {
    const semantic: MemoryEntry = { ...entry, id: makeId(2), category: 'semantic' };
    await repo.bulkPut([entry, semantic]);
    const results = await repo.getByCategory('episodic');
    expect(results).toHaveLength(1);
    expect(results[0].category).toBe('episodic');
  });

  it('getByTags uses multi-entry index', async () => {
    const other: MemoryEntry = { ...entry, id: makeId(2), tags: ['other'] };
    await repo.bulkPut([entry, other]);
    const results = await repo.getByTags('testing');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(entry.id);
  });

  it('getBySourceSession returns entries for a session', async () => {
    const other: MemoryEntry = { ...entry, id: makeId(2), sourceSessionId: makeId(99) };
    await repo.bulkPut([entry, other]);
    const results = await repo.getBySourceSession(makeId(10));
    expect(results).toHaveLength(1);
  });

  it('getAllEmbeddings returns id and embedding for all entries', async () => {
    const entry2: MemoryEntry = { ...entry, id: makeId(2), category: 'semantic' };
    await repo.bulkPut([entry, entry2]);
    const results = await repo.getAllEmbeddings();
    expect(results).toHaveLength(2);
    expect(results[0]).toHaveProperty('id');
    expect(results[0]).toHaveProperty('embedding');
    expect(isFloat32Array(results[0].embedding)).toBe(true);
    expect(Object.keys(results[0])).toEqual(['id', 'embedding']);
  });

  it('getAllEmbeddings returns empty array when no entries', async () => {
    const results = await repo.getAllEmbeddings();
    expect(results).toEqual([]);
  });

  it('recordAccess increments accessCount and updates lastAccessedAt', async () => {
    await repo.put(entry);
    const now = '2025-02-01T12:00:00.000Z' as IsoDateString;
    await repo.recordAccess(entry.id, now);
    const result = await repo.get(entry.id);
    expect(result!.accessCount).toBe(1);
    expect(result!.lastAccessedAt).toBe(now);

    const later = '2025-02-01T13:00:00.000Z' as IsoDateString;
    await repo.recordAccess(entry.id, later);
    const result2 = await repo.get(entry.id);
    expect(result2!.accessCount).toBe(2);
    expect(result2!.lastAccessedAt).toBe(later);
  });

  it('preserves Float32Array through bulkPut and getAll', async () => {
    const embedding384 = new Float32Array(384).fill(0.5);
    const bigEntry: MemoryEntry = { ...entry, id: makeId(3), embedding: embedding384 };
    await repo.bulkPut([bigEntry]);
    const all = await repo.getAll();
    expect(isFloat32Array(all[0].embedding)).toBe(true);
    expect(all[0].embedding.length).toBe(384);
    expect(all[0].embedding[0]).toBeCloseTo(0.5);
  });
});
