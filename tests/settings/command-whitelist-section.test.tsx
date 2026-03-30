import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CommandWhitelistSection } from '@/components/settings/command-whitelist-section';
import { CommandWhitelistStoreContext } from '@/stores/command-whitelist-store-context';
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

function makeEntry(command: string): CommandWhitelistEntry {
  return { id: idGen(), command, createdAt: tsGen(), source: 'settings' };
}

beforeEach(() => {
  idCounter = 0;
});

function renderWithStore(entries: CommandWhitelistEntry[] = []) {
  const repo = makeRepo(entries);
  const store = createCommandWhitelistStore({ commandWhitelistRepo: repo, idGen, tsGen });
  // Pre-load entries synchronously by setting state directly
  store.setState({ entries });

  return render(
    <CommandWhitelistStoreContext.Provider value={store}>
      <CommandWhitelistSection />
    </CommandWhitelistStoreContext.Provider>,
  );
}

describe('CommandWhitelistSection', () => {
  it('renders empty state when no entries', () => {
    renderWithStore();
    expect(screen.getByTestId('whitelist-empty')).toBeDefined();
  });

  it('renders entries with remove buttons', () => {
    const entries = [makeEntry('ls'), makeEntry('git')];
    renderWithStore(entries);

    expect(screen.getByText('ls')).toBeDefined();
    expect(screen.getByText('git')).toBeDefined();
    expect(screen.getByTestId('whitelist-remove-ls')).toBeDefined();
    expect(screen.getByTestId('whitelist-remove-git')).toBeDefined();
  });

  it('disables Add button when input is empty', () => {
    renderWithStore();
    const addButton = screen.getByTestId('whitelist-add-button');
    expect((addButton as HTMLButtonElement).disabled).toBe(true);
  });

  it('enables Add button when input has text', () => {
    renderWithStore();
    const input = screen.getByTestId('whitelist-command-input');
    fireEvent.change(input, { target: { value: 'docker' } });
    const addButton = screen.getByTestId('whitelist-add-button');
    expect((addButton as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows source label for entries', () => {
    const entries = [makeEntry('ls')];
    renderWithStore(entries);
    expect(screen.getByText('(manual)')).toBeDefined();
  });
});
