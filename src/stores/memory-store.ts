import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { MemoryEntry, MemoryCategory, UUIDv7, IsoDateString } from '@/types';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';

export interface MemoryStoreDeps {
  memoryRepo: MemoryEntryRepository;
}

export type MemoryEntryPatch = Partial<Pick<MemoryEntry, 'title' | 'content' | 'confidence' | 'importance' | 'tags'>>;

export interface MemoryStoreState {
  entries: MemoryEntry[];
  loading: boolean;
  filter: MemoryCategory | 'all';
  searchQuery: string;

  loadEntries: () => Promise<void>;
  setFilter: (category: MemoryCategory | 'all') => void;
  setSearchQuery: (query: string) => void;
  deleteEntry: (id: UUIDv7) => Promise<void>;
  updateEntry: (id: UUIDv7, patch: MemoryEntryPatch) => Promise<void>;
}

export function createMemoryStore(deps: MemoryStoreDeps): StoreApi<MemoryStoreState> {
  const { memoryRepo } = deps;

  return createStore<MemoryStoreState>((set, get) => ({
    entries: [],
    loading: false,
    filter: 'all',
    searchQuery: '',

    async loadEntries() {
      set({ loading: true });
      const filter = get().filter;
      const entries =
        filter === 'all'
          ? await memoryRepo.getAll()
          : await memoryRepo.getByCategory(filter);
      set({ entries, loading: false });
    },

    setFilter(category) {
      set({ filter: category });
      get().loadEntries();
    },

    setSearchQuery(query) {
      set({ searchQuery: query });
    },

    async deleteEntry(id) {
      await memoryRepo.delete(id);
      set((state) => ({
        entries: state.entries.filter((e) => e.id !== id),
      }));
    },

    async updateEntry(id, patch) {
      const entry = await memoryRepo.get(id);
      if (!entry) return;
      const updated: MemoryEntry = {
        ...entry,
        ...patch,
        updatedAt: new Date().toISOString() as IsoDateString,
      };
      await memoryRepo.put(updated);
      set((state) => ({
        entries: state.entries.map((e) => (e.id === id ? updated : e)),
      }));
    },
  }));
}
