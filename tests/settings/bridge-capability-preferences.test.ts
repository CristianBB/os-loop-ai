import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createSettingsStore } from '@/stores/settings-store';
import type { SettingsStoreState } from '@/stores/settings-store';
import type { StoreApi } from 'zustand/vanilla';
import type { SecretRecord, CredentialBinding, UUIDv7 } from '@/types';
import { DEFAULT_BRIDGE_CAPABILITY_PREFERENCES } from '@/types';
import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import {
  StubAgentDocumentRepository,
  makeIdGen,
  makeTsGen,
} from './settings-test-helpers';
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

describe('bridge-capability-preferences', () => {
  let store: StoreApi<SettingsStoreState>;
  let agentDocumentRepo: StubAgentDocumentRepository;

  beforeEach(async () => {
    _resetKeyForTesting();
    agentDocumentRepo = new StubAgentDocumentRepository();
    const secretRepo = new StubSecretRecordRepository();
    const bindingRepo = new StubCredentialBindingRepository();
    const idGen = makeIdGen();
    const tsGen = makeTsGen();
    await setupVault('test-passphrase', secretRepo, idGen, tsGen);

    store = createSettingsStore({
      agentDocumentRepo,
      secretRepo,
      bindingRepo,
      db: null,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
  });

  afterEach(() => {
    _resetKeyForTesting();
  });

  it('loads default bridge capability preferences as auto for all domains', async () => {
    await store.getState().loadSettings();
    const { settings } = store.getState();
    expect(settings).not.toBeNull();
    expect(settings!.bridgeCapabilityPreferences).toEqual(DEFAULT_BRIDGE_CAPABILITY_PREFERENCES);
  });

  it('updates individual bridge capability preferences', async () => {
    await store.getState().loadSettings();
    await store.getState().updateBridgeCapabilityPreferences({ mcp: 'prefer_bridge' });

    const { settings } = store.getState();
    expect(settings!.bridgeCapabilityPreferences.mcp).toBe('prefer_bridge');
    // Others unchanged
    expect(settings!.bridgeCapabilityPreferences.awake).toBe('auto');
    expect(settings!.bridgeCapabilityPreferences.scheduler).toBe('auto');
    expect(settings!.bridgeCapabilityPreferences.filesystem).toBe('auto');
  });

  it('updates multiple bridge capability preferences at once', async () => {
    await store.getState().loadSettings();
    await store.getState().updateBridgeCapabilityPreferences({
      awake: 'prefer_bridge',
      filesystem: 'prefer_browser',
    });

    const { settings } = store.getState();
    expect(settings!.bridgeCapabilityPreferences.mcp).toBe('auto');
    expect(settings!.bridgeCapabilityPreferences.awake).toBe('prefer_bridge');
    expect(settings!.bridgeCapabilityPreferences.scheduler).toBe('auto');
    expect(settings!.bridgeCapabilityPreferences.filesystem).toBe('prefer_browser');
  });

  it('persists bridge capability preferences across reloads', async () => {
    await store.getState().loadSettings();
    await store.getState().updateBridgeCapabilityPreferences({ scheduler: 'prefer_bridge' });

    // Create a new store pointing at the same repo
    const store2 = createSettingsStore({
      agentDocumentRepo,
      secretRepo: new StubSecretRecordRepository(),
      bindingRepo: new StubCredentialBindingRepository(),
      db: null,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
    await store2.getState().loadSettings();

    const { settings } = store2.getState();
    expect(settings!.bridgeCapabilityPreferences.scheduler).toBe('prefer_bridge');
  });
});
