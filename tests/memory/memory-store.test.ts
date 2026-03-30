import { describe, it, expect, beforeEach } from 'vitest';
import { createMemoryStore } from '@/stores/memory-store';
import type { MemoryEntry, UUIDv7, IsoDateString, MemoryCategory } from '@/types';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';

let counter = 0;
const idGen = () => `01942e8f-0000-7000-8000-${String(++counter).padStart(12, '0')}` as UUIDv7;
const now = '2025-01-01T00:00:00.000Z' as IsoDateString;

function makeEntry(overrides: Partial<MemoryEntry> = {}): MemoryEntry {
  return {
    id: idGen(),
    agentId: '00000000-0000-7000-8000-000000000001' as UUIDv7,
    title: 'Test memory',
    category: 'episodic' as MemoryCategory,
    content: 'Some remembered content',
    embedding: new Float32Array(384),
    confidence: 0.9,
    importance: 0.8,
    sensitivity: 'normal',
    sourceSessionId: null,
    sourceMessageId: null,
    sourceRefs: [],
    tags: ['test'],
    accessCount: 0,
    lastAccessedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

class StubMemoryEntryRepository implements MemoryEntryRepository {
  private entries: MemoryEntry[] = [];

  async get(id: string) {
    return this.entries.find((e) => e.id === id);
  }
  async getAll() {
    return [...this.entries];
  }
  async put(entity: MemoryEntry) {
    const idx = this.entries.findIndex((e) => e.id === entity.id);
    if (idx >= 0) this.entries[idx] = entity;
    else this.entries.push(entity);
    return entity.id;
  }
  async bulkPut(entities: MemoryEntry[]) {
    for (const e of entities) await this.put(e);
    return entities.map((e) => e.id);
  }
  async delete(id: string) {
    this.entries = this.entries.filter((e) => e.id !== id);
  }
  async count() {
    return this.entries.length;
  }
  async clear() {
    this.entries = [];
  }
  async getByCategory(category: MemoryCategory) {
    return this.entries.filter((e) => e.category === category);
  }
  async getByTags(tag: string) {
    return this.entries.filter((e) => e.tags.includes(tag));
  }
  async getBySourceSession(sessionId: UUIDv7) {
    return this.entries.filter((e) => e.sourceSessionId === sessionId);
  }
  async getAllEmbeddings() {
    return this.entries.map(({ id, embedding }) => ({ id, embedding }));
  }
  async recordAccess(_id: UUIDv7, _now: IsoDateString) {}

  seed(entries: MemoryEntry[]) {
    this.entries = [...entries];
  }
}

describe('Memory Store', () => {
  let repo: StubMemoryEntryRepository;

  beforeEach(() => {
    counter = 0;
    repo = new StubMemoryEntryRepository();
  });

  it('starts with empty entries and loading false', () => {
    const store = createMemoryStore({ memoryRepo: repo });
    const state = store.getState();
    expect(state.entries).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.filter).toBe('all');
    expect(state.searchQuery).toBe('');
  });

  it('loadEntries fetches all entries when filter is all', async () => {
    const entries = [makeEntry({ category: 'episodic' }), makeEntry({ category: 'semantic' })];
    repo.seed(entries);

    const store = createMemoryStore({ memoryRepo: repo });
    await store.getState().loadEntries();

    expect(store.getState().entries).toHaveLength(2);
    expect(store.getState().loading).toBe(false);
  });

  it('loadEntries fetches by category when filter is set', async () => {
    const entries = [
      makeEntry({ category: 'episodic' }),
      makeEntry({ category: 'semantic' }),
      makeEntry({ category: 'episodic' }),
    ];
    repo.seed(entries);

    const store = createMemoryStore({ memoryRepo: repo });
    store.getState().setFilter('episodic');
    // setFilter triggers loadEntries internally
    // Wait for the async load
    await new Promise((r) => setTimeout(r, 10));

    expect(store.getState().entries).toHaveLength(2);
    expect(store.getState().filter).toBe('episodic');
  });

  it('deleteEntry removes the entry', async () => {
    const entry = makeEntry();
    repo.seed([entry]);

    const store = createMemoryStore({ memoryRepo: repo });
    await store.getState().loadEntries();
    expect(store.getState().entries).toHaveLength(1);

    await store.getState().deleteEntry(entry.id);
    expect(store.getState().entries).toHaveLength(0);
    expect(await repo.count()).toBe(0);
  });

  it('setSearchQuery updates the query', () => {
    const store = createMemoryStore({ memoryRepo: repo });
    store.getState().setSearchQuery('test query');
    expect(store.getState().searchQuery).toBe('test query');
  });
});
