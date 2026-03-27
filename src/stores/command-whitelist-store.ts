import { createStore } from 'zustand/vanilla';
import type { UUIDv7, IsoDateString, CommandWhitelistEntry, CommandWhitelistSource } from '@/types';
import type { CommandWhitelistRepository } from '@/lib/db/repositories/interfaces';

export interface CommandWhitelistStoreDeps {
  commandWhitelistRepo: CommandWhitelistRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface CommandWhitelistStoreState {
  entries: CommandWhitelistEntry[];
  loading: boolean;
  error: string | null;

  loadEntries(): Promise<void>;
  addCommand(command: string, source: CommandWhitelistSource): Promise<void>;
  removeCommand(id: UUIDv7): Promise<void>;
  isCommandWhitelisted(command: string): boolean;
  getWhitelistedCommandSet(): ReadonlySet<string>;
}

export function createCommandWhitelistStore(deps: CommandWhitelistStoreDeps) {
  return createStore<CommandWhitelistStoreState>((set, get) => ({
    entries: [],
    loading: false,
    error: null,

    async loadEntries() {
      set({ loading: true, error: null });
      try {
        const entries = await deps.commandWhitelistRepo.getAll();
        set({ entries, loading: false });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    async addCommand(command: string, source: CommandWhitelistSource) {
      set({ error: null });
      const normalizedCommand = command.trim().toLowerCase();
      if (!normalizedCommand) return;

      // Already whitelisted — no-op
      if (get().entries.some((e) => e.command === normalizedCommand)) return;

      const entry: CommandWhitelistEntry = {
        id: deps.idGen(),
        command: normalizedCommand,
        createdAt: deps.tsGen(),
        source,
      };

      try {
        await deps.commandWhitelistRepo.put(entry);
        set({ entries: [...get().entries, entry] });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    async removeCommand(id: UUIDv7) {
      set({ error: null });
      try {
        await deps.commandWhitelistRepo.delete(id);
        set({ entries: get().entries.filter((e) => e.id !== id) });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    isCommandWhitelisted(command: string): boolean {
      const normalized = command.trim().toLowerCase();
      return get().entries.some((e) => e.command === normalized);
    },

    getWhitelistedCommandSet(): ReadonlySet<string> {
      return new Set(get().entries.map((e) => e.command));
    },
  }));
}
