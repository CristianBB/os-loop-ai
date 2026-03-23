import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProviderSettingsSection } from '@/components/settings/provider-settings-section';
import { createSettingsStore } from '@/stores/settings-store';
import type { SettingsStoreState } from '@/stores/settings-store';
import type { StoreApi } from 'zustand/vanilla';
import type { SecretRecord, CredentialBinding, UUIDv7 } from '@/types';
import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import {
  StubAgentDocumentRepository,
  makeIdGen,
  makeTsGen,
} from './settings-test-helpers';
import { SettingsTestWrapper } from './settings-test-wrapper';
import { setupVault, _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';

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

async function createTestStore() {
  const secretRepo = new StubSecretRecordRepository();
  const idGen = makeIdGen();
  const tsGen = makeTsGen();

  // Unlock vault so provider key operations work
  _resetKeyForTesting();
  await setupVault('test-passphrase', secretRepo, idGen, tsGen);

  return createSettingsStore({
    agentDocumentRepo: new StubAgentDocumentRepository(),
    secretRepo,
    bindingRepo: new StubCredentialBindingRepository(),
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  });
}

describe('ProviderSettingsSection', () => {
  let store: StoreApi<SettingsStoreState>;

  beforeEach(async () => {
    store = await createTestStore();
    await store.getState().loadSettings();
  });

  afterEach(() => {
    _resetKeyForTesting();
  });

  it('renders provider cards for openai, gemini, and claude', () => {
    render(
      <SettingsTestWrapper store={store}>
        <ProviderSettingsSection />
      </SettingsTestWrapper>,
    );
    expect(screen.getByTestId('provider-openai')).toBeInTheDocument();
    expect(screen.getByTestId('provider-gemini')).toBeInTheDocument();
    expect(screen.getByTestId('provider-claude')).toBeInTheDocument();
  });

  it('shows API key input fields', () => {
    render(
      <SettingsTestWrapper store={store}>
        <ProviderSettingsSection />
      </SettingsTestWrapper>,
    );
    const passwordInputs = screen.getAllByPlaceholderText(/api key/i);
    expect(passwordInputs.length).toBe(3);
    passwordInputs.forEach((input) => {
      expect(input).toHaveAttribute('type', 'password');
    });
  });

  it('saves API key and shows configured status', async () => {
    const user = userEvent.setup();
    render(
      <SettingsTestWrapper store={store}>
        <ProviderSettingsSection />
      </SettingsTestWrapper>,
    );
    const openaiSection = screen.getByTestId('provider-openai');
    const input = within(openaiSection).getByPlaceholderText(/api key/i);
    const saveBtn = within(openaiSection).getByRole('button', { name: /save key/i });

    await user.type(input, 'sk-test-key-123');
    await user.click(saveBtn);

    expect(within(openaiSection).getByText(/configured/i)).toBeInTheDocument();
  });

  it('clears the input field after saving', async () => {
    const user = userEvent.setup();
    render(
      <SettingsTestWrapper store={store}>
        <ProviderSettingsSection />
      </SettingsTestWrapper>,
    );
    const openaiSection = screen.getByTestId('provider-openai');
    const input = within(openaiSection).getByPlaceholderText(/api key/i) as HTMLInputElement;
    const saveBtn = within(openaiSection).getByRole('button', { name: /save key/i });

    await user.type(input, 'sk-test-key-123');
    await user.click(saveBtn);

    expect(input.value).toBe('');
  });
});

function within(element: HTMLElement) {
  const { within: rtlWithin } = require('@testing-library/react');
  return rtlWithin(element);
}
