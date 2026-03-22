import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsView } from '@/components/settings/settings-view';
import { createSettingsStore } from '@/stores/settings-store';
import type { SettingsStoreState } from '@/stores/settings-store';
import type { StoreApi } from 'zustand/vanilla';
import type { SecretRecord, CredentialBinding, UUIDv7, IsoDateString } from '@/types';
import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import {
  StubAgentDocumentRepository,
  makeIdGen,
  makeTsGen,
  makeAgentSettings,
} from './settings-test-helpers';
import { SettingsTestWrapper } from './settings-test-wrapper';

class StubSecretRecordRepository implements SecretRecordRepository {
  private store = new Map<string, SecretRecord>();
  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: SecretRecord) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: SecretRecord[]) { return Promise.all(entities.map((e) => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByName(name: string) { return [...this.store.values()].find((s) => s.name === name); }
}

class StubCredentialBindingRepository implements CredentialBindingRepository {
  private store = new Map<string, CredentialBinding>();
  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: CredentialBinding) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: CredentialBinding[]) { return Promise.all(entities.map((e) => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getBySecretId(id: UUIDv7) { return [...this.store.values()].filter((b) => b.secretId === id); }
  async getByTarget(targetType: string, targetId: string) {
    return [...this.store.values()].filter((b) => b.targetType === targetType && b.targetId === targetId);
  }
  async getActive() { return [...this.store.values()].filter((b) => b.revokedAt === null); }
}

function createTestStore() {
  return createSettingsStore({
    agentDocumentRepo: new StubAgentDocumentRepository(),
    secretRepo: new StubSecretRecordRepository(),
    bindingRepo: new StubCredentialBindingRepository(),
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  });
}

describe('SettingsView', () => {
  let store: StoreApi<SettingsStoreState>;

  beforeEach(async () => {
    store = createTestStore();
    await store.getState().loadSettings();
  });

  it('renders with General tab active by default', () => {
    render(
      <SettingsTestWrapper store={store}>
        <SettingsView />
      </SettingsTestWrapper>,
    );
    expect(screen.getByRole('tab', { name: /general/i, selected: true })).toBeInTheDocument();
    expect(screen.getByLabelText(/default provider/i)).toBeInTheDocument();
  });

  it('switches to Providers tab', async () => {
    const user = userEvent.setup();
    render(
      <SettingsTestWrapper store={store}>
        <SettingsView />
      </SettingsTestWrapper>,
    );
    await user.click(screen.getByRole('tab', { name: /providers/i }));
    expect(screen.getByTestId('provider-openai')).toBeInTheDocument();
    expect(screen.getByTestId('provider-gemini')).toBeInTheDocument();
    expect(screen.getByTestId('provider-claude')).toBeInTheDocument();
  });

  it('switches to Compaction tab', async () => {
    const user = userEvent.setup();
    render(
      <SettingsTestWrapper store={store}>
        <SettingsView />
      </SettingsTestWrapper>,
    );
    await user.click(screen.getByRole('tab', { name: /compaction/i }));
    expect(screen.getByLabelText(/max turns/i)).toBeInTheDocument();
  });

  it('switches to Memory tab', async () => {
    const user = userEvent.setup();
    render(
      <SettingsTestWrapper store={store}>
        <SettingsView />
      </SettingsTestWrapper>,
    );
    await user.click(screen.getByRole('tab', { name: /memory/i }));
    expect(screen.getByLabelText(/max results/i)).toBeInTheDocument();
  });

  it('switches to UI tab', async () => {
    const user = userEvent.setup();
    render(
      <SettingsTestWrapper store={store}>
        <SettingsView />
      </SettingsTestWrapper>,
    );
    await user.click(screen.getByRole('tab', { name: /ui/i }));
    expect(screen.getByLabelText(/theme/i)).toBeInTheDocument();
  });

  it('switches to Sync tab', async () => {
    const user = userEvent.setup();
    render(
      <SettingsTestWrapper store={store}>
        <SettingsView />
      </SettingsTestWrapper>,
    );
    await user.click(screen.getByRole('tab', { name: /sync/i }));
    expect(screen.getByLabelText(/enable sync/i)).toBeInTheDocument();
  });

  it('loads persisted settings on mount', () => {
    render(
      <SettingsTestWrapper store={store}>
        <SettingsView />
      </SettingsTestWrapper>,
    );
    const providerSelect = screen.getByLabelText(/default provider/i) as HTMLSelectElement;
    expect(providerSelect.value).toBe('openai');
  });
});
