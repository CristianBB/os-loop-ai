import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { AgentSettings, UUIDv7, IsoDateString } from '@/types';
import type {
  AgentDocumentRepository,
  SecretRecordRepository,
  CredentialBindingRepository,
} from '@/lib/db/repositories/interfaces';
import { loadSettings, updateSettings } from '@/lib/settings/settings-service';
import {
  saveProviderApiKey as saveKey,
  removeProviderApiKey as removeKey,
  hasProviderApiKey as hasKey,
} from '@/lib/settings/provider-config-service';

export interface SettingsStoreDeps {
  agentDocumentRepo: AgentDocumentRepository;
  secretRepo: SecretRecordRepository;
  bindingRepo: CredentialBindingRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface SettingsStoreState {
  settings: AgentSettings | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  validationErrors: string[];
  providerKeyStatus: Record<string, boolean>;

  loadSettings: () => Promise<void>;
  updateProvider: (provider: string) => Promise<void>;
  updateModel: (provider: string, model: string) => Promise<void>;
  updateCompactionThresholds: (thresholds: AgentSettings['compactionThresholds']) => Promise<void>;
  updateMemoryRetrievalLimits: (limits: AgentSettings['memoryRetrievalLimits']) => Promise<void>;
  updateUiPreferences: (prefs: Partial<AgentSettings['uiPreferences']>) => Promise<void>;
  updateSyncPreferences: (prefs: Partial<AgentSettings['syncPreferences']>) => Promise<void>;
  updateMarketplacePreferences: (
    prefs: Partial<AgentSettings['marketplacePreferences']>,
  ) => Promise<void>;
  saveProviderApiKey: (vendor: string, apiKey: string) => Promise<void>;
  removeProviderApiKey: (vendor: string) => Promise<void>;
  checkProviderApiKeys: () => Promise<void>;
}

const VENDORS = ['openai', 'gemini', 'claude'] as const;

export function createSettingsStore(deps: SettingsStoreDeps): StoreApi<SettingsStoreState> {
  const { agentDocumentRepo, secretRepo, bindingRepo, idGen, tsGen } = deps;
  const settingsDeps = { agentDocumentRepo, idGen, tsGen };
  const providerDeps = { secretRepo, bindingRepo, idGen, tsGen };

  return createStore<SettingsStoreState>((set, get) => ({
    settings: null,
    loading: false,
    saving: false,
    error: null,
    validationErrors: [],
    providerKeyStatus: {},

    async loadSettings() {
      set({ loading: true, error: null });
      const settings = await loadSettings(settingsDeps);
      set({ settings, loading: false });
    },

    async updateProvider(provider: string) {
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { defaultProvider: provider });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateModel(provider: string, model: string) {
      set({ saving: true, validationErrors: [] });
      try {
        const current = get().settings;
        if (!current) return;
        const updated = await updateSettings(settingsDeps, {
          defaultModelPerProvider: { ...current.defaultModelPerProvider, [provider]: model },
        });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateCompactionThresholds(thresholds) {
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { compactionThresholds: thresholds });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateMemoryRetrievalLimits(limits) {
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { memoryRetrievalLimits: limits });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateUiPreferences(prefs) {
      set({ saving: true, validationErrors: [] });
      try {
        const current = get().settings;
        if (!current) return;
        const updated = await updateSettings(settingsDeps, {
          uiPreferences: { ...current.uiPreferences, ...prefs },
        });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateSyncPreferences(prefs) {
      set({ saving: true, validationErrors: [] });
      try {
        const current = get().settings;
        if (!current) return;
        const updated = await updateSettings(settingsDeps, {
          syncPreferences: { ...current.syncPreferences, ...prefs },
        });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateMarketplacePreferences(prefs) {
      set({ saving: true, validationErrors: [] });
      try {
        const current = get().settings;
        if (!current) return;
        const updated = await updateSettings(settingsDeps, {
          marketplacePreferences: { ...current.marketplacePreferences, ...prefs },
        });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async saveProviderApiKey(vendor: string, apiKey: string) {
      await saveKey(providerDeps, vendor, apiKey);
      set((state) => ({
        providerKeyStatus: { ...state.providerKeyStatus, [vendor]: true },
      }));
    },

    async removeProviderApiKey(vendor: string) {
      await removeKey(providerDeps, vendor);
      set((state) => ({
        providerKeyStatus: { ...state.providerKeyStatus, [vendor]: false },
      }));
    },

    async checkProviderApiKeys() {
      const status: Record<string, boolean> = {};
      for (const vendor of VENDORS) {
        status[vendor] = await hasKey(providerDeps, vendor);
      }
      set({ providerKeyStatus: status });
    },
  }));
}
