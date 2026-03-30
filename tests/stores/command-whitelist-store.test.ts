import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createCommandWhitelistStore } from '@/stores/command-whitelist-store';
import type { CommandWhitelistRepository } from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString, CommandWhitelistEntry } from '@/types';

let idCounter = 0;
const idGen = () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => '2025-03-01T00:00:00.000Z' as IsoDateString;

function makeRepo(initial: CommandWhitelistEntry[] = []): CommandWhitelistRepository {
  const data = new Map<string, CommandWhitelistEntry>(initial.map((e) => [e.id, e]));
  return {
    get: vi.fn(async (id: string) => data.get(id)),
    getAll: vi.fn(async () => Array.from(data.values())),
    put: vi.fn(async (entry: CommandWhitelistEntry) => { data.set(entry.id, entry); return entry.id; }),
    bulkPut: vi.fn(async () => []),
    delete: vi.fn(async (id: string) => { data.delete(id); }),
    count: vi.fn(async () => data.size),
    clear: vi.fn(async () => data.clear()),
    getByCommand: vi.fn(async (cmd: string) => Array.from(data.values()).find((e) => e.command === cmd)),
  };
}

function makeEntry(command: string, id?: string): CommandWhitelistEntry {
  return {
    id: (id ?? idGen()) as UUIDv7,
    command,
    createdAt: tsGen(),
    source: 'settings',
  };
}

beforeEach(() => {
  idCounter = 0;
});

describe('CommandWhitelistStore', () => {
  it('loadEntries fetches all from repo', async () => {
    const entries = [makeEntry('ls'), makeEntry('git')];
    const repo = makeRepo(entries);
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });

    await store.getState().loadEntries();

    expect(store.getState().entries).toHaveLength(2);
    expect(store.getState().loading).toBe(false);
    expect(repo.getAll).toHaveBeenCalledTimes(1);
  });

  it('addCommand persists and updates state', async () => {
    const repo = makeRepo();
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });

    await store.getState().addCommand('docker', 'approval_card');

    expect(store.getState().entries).toHaveLength(1);
    expect(store.getState().entries[0].command).toBe('docker');
    expect(store.getState().entries[0].source).toBe('approval_card');
    expect(repo.put).toHaveBeenCalledTimes(1);
  });

  it('addCommand normalizes to lowercase and trims', async () => {
    const repo = makeRepo();
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });

    await store.getState().addCommand('  Docker  ', 'settings');

    expect(store.getState().entries[0].command).toBe('docker');
  });

  it('addCommand is a no-op for empty string', async () => {
    const repo = makeRepo();
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });

    await store.getState().addCommand('   ', 'settings');

    expect(store.getState().entries).toHaveLength(0);
    expect(repo.put).not.toHaveBeenCalled();
  });

  it('addCommand is a no-op if already whitelisted', async () => {
    const existing = makeEntry('ls');
    const repo = makeRepo([existing]);
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });
    await store.getState().loadEntries();

    await store.getState().addCommand('ls', 'settings');

    expect(store.getState().entries).toHaveLength(1);
    // Only the initial getAll from loadEntries, no put
    expect(repo.put).not.toHaveBeenCalled();
  });

  it('removeCommand deletes from repo and state', async () => {
    const entry = makeEntry('rm', 'test-id-1');
    const repo = makeRepo([entry]);
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });
    await store.getState().loadEntries();

    expect(store.getState().entries).toHaveLength(1);

    await store.getState().removeCommand(entry.id);

    expect(store.getState().entries).toHaveLength(0);
    expect(repo.delete).toHaveBeenCalledWith(entry.id);
  });

  it('isCommandWhitelisted checks in-memory entries', async () => {
    const entries = [makeEntry('ls'), makeEntry('git')];
    const repo = makeRepo(entries);
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });
    await store.getState().loadEntries();

    expect(store.getState().isCommandWhitelisted('ls')).toBe(true);
    expect(store.getState().isCommandWhitelisted('LS')).toBe(true);
    expect(store.getState().isCommandWhitelisted('git')).toBe(true);
    expect(store.getState().isCommandWhitelisted('rm')).toBe(false);
  });

  it('getWhitelistedCommandSet returns a Set of commands', async () => {
    const entries = [makeEntry('ls'), makeEntry('git')];
    const repo = makeRepo(entries);
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });
    await store.getState().loadEntries();

    const set = store.getState().getWhitelistedCommandSet();
    expect(set.has('ls')).toBe(true);
    expect(set.has('git')).toBe(true);
    expect(set.has('rm')).toBe(false);
  });

  it('handles repo error during loadEntries', async () => {
    const repo = makeRepo();
    (repo.getAll as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('DB error'));
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });

    await store.getState().loadEntries();

    expect(store.getState().error).toBe('DB error');
    expect(store.getState().loading).toBe(false);
  });

  it('handles repo error during addCommand', async () => {
    const repo = makeRepo();
    (repo.put as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('Write failed'));
    const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });

    await store.getState().addCommand('ls', 'settings');

    expect(store.getState().error).toBe('Write failed');
    expect(store.getState().entries).toHaveLength(0);
  });
});
