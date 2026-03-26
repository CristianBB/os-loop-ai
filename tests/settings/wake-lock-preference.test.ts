import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createSettingsStore } from '@/stores/settings-store';
import type { SettingsStoreState } from '@/stores/settings-store';
import type { StoreApi } from 'zustand/vanilla';
import {
  StubAgentDocumentRepository,
  makeIdGen,
  makeTsGen,
} from './settings-test-helpers';
import { setupVault, _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';

class StubSecretRecordRepository {
  private store = new Map<string, unknown>();
  async get(id: string) { return this.store.get(id) as never; }
  async getAll() { return [...this.store.values()] as never[]; }
  async put(entity: { id: string }) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: { id: string }[]) { return entities.map((e) => { this.store.set(e.id, e); return e.id; }); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getByName(name: string) { return [...this.store.values()].find((s: unknown) => (s as { name: string }).name === name) as never; }
}

class StubCredentialBindingRepository {
  private store = new Map<string, unknown>();
  async get(id: string) { return this.store.get(id) as never; }
  async getAll() { return [...this.store.values()] as never[]; }
  async put(entity: { id: string }) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: { id: string }[]) { return entities.map((e) => { this.store.set(e.id, e); return e.id; }); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }
  async getBySecretId() { return [] as never[]; }
  async getByTarget() { return [] as never[]; }
  async getActive() { return [] as never[]; }
}

describe('wake lock preference in settings store', () => {
  let store: StoreApi<SettingsStoreState>;

  beforeEach(async () => {
    _resetKeyForTesting();
    const agentDocumentRepo = new StubAgentDocumentRepository();
    const secretRepo = new StubSecretRecordRepository();
    const bindingRepo = new StubCredentialBindingRepository();

    const idGen = makeIdGen();
    const tsGen = makeTsGen();

    await setupVault('test-passphrase', secretRepo as never, idGen, tsGen);

    store = createSettingsStore({
      agentDocumentRepo,
      secretRepo: secretRepo as never,
      bindingRepo: bindingRepo as never,
      db: null,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
  });

  afterEach(() => {
    _resetKeyForTesting();
  });

  it('loads default wakeLockPreference as ask_every_time', async () => {
    await store.getState().loadSettings();
    const { settings } = store.getState();
    expect(settings).not.toBeNull();
    expect(settings!.wakeLockPreference).toBe('ask_every_time');
  });

  it('updates wakeLockPreference to allow_agent', async () => {
    await store.getState().loadSettings();
    await store.getState().updateWakeLockPreference('allow_agent');
    const { settings } = store.getState();
    expect(settings!.wakeLockPreference).toBe('allow_agent');
  });

  it('updates wakeLockPreference to never', async () => {
    await store.getState().loadSettings();
    await store.getState().updateWakeLockPreference('never');
    const { settings } = store.getState();
    expect(settings!.wakeLockPreference).toBe('never');
  });

  it('persists wakeLockPreference across loads', async () => {
    await store.getState().loadSettings();
    await store.getState().updateWakeLockPreference('never');

    // Reload settings from the same repo
    await store.getState().loadSettings();
    const { settings } = store.getState();
    expect(settings!.wakeLockPreference).toBe('never');
  });
});
