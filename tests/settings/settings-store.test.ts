import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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

describe('settings-store', () => {
  let store: StoreApi<SettingsStoreState>;
  let agentDocumentRepo: StubAgentDocumentRepository;
  let secretRepo: StubSecretRecordRepository;
  let bindingRepo: StubCredentialBindingRepository;

  beforeEach(async () => {
    _resetKeyForTesting();
    agentDocumentRepo = new StubAgentDocumentRepository();
    secretRepo = new StubSecretRecordRepository();
    bindingRepo = new StubCredentialBindingRepository();

    const idGen = makeIdGen();
    const tsGen = makeTsGen();

    // Unlock vault so provider key operations work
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

  describe('loadSettings', () => {
    it('creates defaults when no settings exist', async () => {
      await store.getState().loadSettings();
      const { settings, loading } = store.getState();
      expect(settings).not.toBeNull();
      expect(settings!.defaultProvider).toBe('openai');
      expect(settings!.model).toBe('gpt-5.4');
      expect(loading).toBe(false);
    });

    it('populates from existing repository data', async () => {
      const existing = makeAgentSettings({ defaultProvider: 'gemini', model: 'gemini-2.5-pro' });
      await agentDocumentRepo.put(existing);

      await store.getState().loadSettings();
      const { settings } = store.getState();
      expect(settings!.defaultProvider).toBe('gemini');
      expect(settings!.model).toBe('gemini-2.5-pro');
    });
  });

  describe('updateProvider', () => {
    it('updates persisted and store state when provider key exists', async () => {
      await store.getState().loadSettings();
      // Pre-configure gemini as having an API key
      await store.getState().saveProviderApiKey('gemini', 'test-key-123');
      await store.getState().updateProvider('gemini');

      const { settings, validationErrors } = store.getState();
      expect(settings!.defaultProvider).toBe('gemini');
      expect(validationErrors).toEqual([]);
    });

    it('sets pendingProviderSwitch when provider is not configured', async () => {
      await store.getState().loadSettings();
      await store.getState().updateProvider('gemini');

      const { pendingProviderSwitch, settings } = store.getState();
      expect(pendingProviderSwitch).toBe('gemini');
      // Provider should NOT have changed yet
      expect(settings!.defaultProvider).toBe('openai');
    });

    it('completePendingProviderSwitch persists the switch', async () => {
      await store.getState().loadSettings();
      await store.getState().updateProvider('claude');
      expect(store.getState().pendingProviderSwitch).toBe('claude');

      await store.getState().completePendingProviderSwitch();

      const { settings, pendingProviderSwitch } = store.getState();
      expect(settings!.defaultProvider).toBe('claude');
      expect(pendingProviderSwitch).toBeNull();
    });

    it('cancelPendingProviderSwitch clears pending state', async () => {
      await store.getState().loadSettings();
      await store.getState().updateProvider('claude');
      expect(store.getState().pendingProviderSwitch).toBe('claude');

      store.getState().cancelPendingProviderSwitch();
      expect(store.getState().pendingProviderSwitch).toBeNull();
    });
  });

  describe('updatePreferredLanguage', () => {
    it('updates language for valid code', async () => {
      await store.getState().loadSettings();
      await store.getState().updatePreferredLanguage('es');

      const { settings } = store.getState();
      expect(settings!.preferredLanguage).toBe('es');
    });

    it('rejects unsupported language code', async () => {
      await store.getState().loadSettings();
      await store.getState().updatePreferredLanguage('zz-invalid');

      const { validationErrors, settings } = store.getState();
      expect(validationErrors.length).toBeGreaterThan(0);
      expect(settings!.preferredLanguage).toBe('en');
    });
  });

  describe('updateModel', () => {
    it('updates defaultModelPerProvider for given vendor', async () => {
      await store.getState().loadSettings();
      await store.getState().updateModel('openai', 'gpt-5.4-mini');

      const { settings } = store.getState();
      expect(settings!.defaultModelPerProvider['openai']).toBe('gpt-5.4-mini');
    });
  });

  describe('updateCompactionThresholds', () => {
    it('saves valid thresholds', async () => {
      await store.getState().loadSettings();
      await store.getState().updateCompactionThresholds({
        maxTurns: 100,
        maxTokenBudget: 16000,
        preserveRecentTurns: 20,
      });

      const { settings, validationErrors } = store.getState();
      expect(settings!.compactionThresholds.maxTurns).toBe(100);
      expect(validationErrors).toEqual([]);
    });

    it('sets errors for invalid thresholds', async () => {
      await store.getState().loadSettings();
      await store.getState().updateCompactionThresholds({
        maxTurns: -1,
        maxTokenBudget: 8000,
        preserveRecentTurns: 10,
      });

      const { validationErrors } = store.getState();
      expect(validationErrors.length).toBeGreaterThan(0);
    });
  });

  describe('updateMemoryRetrievalLimits', () => {
    it('saves valid limits', async () => {
      await store.getState().loadSettings();
      await store.getState().updateMemoryRetrievalLimits({
        maxResults: 20,
        minRelevanceScore: 0.7,
      });

      const { settings, validationErrors } = store.getState();
      expect(settings!.memoryRetrievalLimits.maxResults).toBe(20);
      expect(settings!.memoryRetrievalLimits.minRelevanceScore).toBe(0.7);
      expect(validationErrors).toEqual([]);
    });

    it('sets errors for invalid limits', async () => {
      await store.getState().loadSettings();
      await store.getState().updateMemoryRetrievalLimits({
        maxResults: 0,
        minRelevanceScore: 2.0,
      });

      const { validationErrors } = store.getState();
      expect(validationErrors.length).toBeGreaterThan(0);
    });
  });

  describe('updateSyncPreferences', () => {
    it('updates sync preference', async () => {
      await store.getState().loadSettings();
      await store.getState().updateSyncPreferences({ enabled: true });

      const { settings } = store.getState();
      expect(settings!.syncPreferences.enabled).toBe(true);
    });
  });

  describe('updateMarketplacePreferences', () => {
    it('updates marketplace preferences', async () => {
      await store.getState().loadSettings();
      await store.getState().updateMarketplacePreferences({ allowPrerelease: true });

      const { settings } = store.getState();
      expect(settings!.marketplacePreferences.allowPrerelease).toBe(true);
      expect(settings!.marketplacePreferences.autoUpdateInstalled).toBe(true);
    });
  });

  describe('updateBridgePort', () => {
    it('persists a valid port', async () => {
      await store.getState().loadSettings();
      await store.getState().updateBridgePort(9000);

      const { settings, validationErrors } = store.getState();
      expect(settings!.bridgePort).toBe(9000);
      expect(validationErrors).toEqual([]);
    });

    it('rejects an invalid port', async () => {
      await store.getState().loadSettings();
      await store.getState().updateBridgePort(80);

      const { validationErrors } = store.getState();
      expect(validationErrors.length).toBeGreaterThan(0);
    });

    it('reuses the persisted bridge port after reloading settings', async () => {
      await store.getState().loadSettings();
      await store.getState().updateBridgePort(49001);

      const reloadedStore = createSettingsStore({
        agentDocumentRepo,
        secretRepo,
        bindingRepo,
        db: null,
        idGen: makeIdGen(),
        tsGen: makeTsGen(),
      });

      await reloadedStore.getState().loadSettings();

      expect(reloadedStore.getState().settings!.bridgePort).toBe(49001);
    });
  });

  describe('provider API key status', () => {
    it('saveProviderApiKey updates providerKeyStatus', async () => {
      await store.getState().loadSettings();
      await store.getState().saveProviderApiKey('openai', 'sk-test-123');

      const { providerKeyStatus } = store.getState();
      expect(providerKeyStatus['openai']).toBe(true);
    });

    it('checkProviderApiKeys populates status for all vendors', async () => {
      await store.getState().loadSettings();
      await store.getState().saveProviderApiKey('gemini', 'key-123');
      await store.getState().checkProviderApiKeys();

      const { providerKeyStatus } = store.getState();
      expect(providerKeyStatus['gemini']).toBe(true);
      expect(providerKeyStatus['openai']).toBe(false);
      expect(providerKeyStatus['claude']).toBe(false);
    });

    it('removeProviderApiKey clears status', async () => {
      await store.getState().loadSettings();
      await store.getState().saveProviderApiKey('openai', 'sk-test');
      expect(store.getState().providerKeyStatus['openai']).toBe(true);

      await store.getState().removeProviderApiKey('openai');
      expect(store.getState().providerKeyStatus['openai']).toBe(false);
    });
  });
});
