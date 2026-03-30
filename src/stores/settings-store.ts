import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { AgentSettings, UUIDv7, IsoDateString, WakeLockPreference, BridgeCapabilityPreferences } from '@/types';
import type {
  AgentDocumentRepository,
  SecretRecordRepository,
  CredentialBindingRepository,
} from '@/lib/db/repositories/interfaces';
import type { AppDatabase } from '@/lib/db/database';
import { loadSettings, updateSettings } from '@/lib/settings/settings-service';
import {
  saveProviderApiKey as saveKey,
  removeProviderApiKey as removeKey,
  hasProviderApiKey as hasKey,
} from '@/lib/settings/provider-config-service';
import { SUPPORTED_LANGUAGES } from '@/lib/settings/supported-languages';

export interface SettingsStoreDeps {
  agentDocumentRepo: AgentDocumentRepository;
  secretRepo: SecretRecordRepository;
  bindingRepo: CredentialBindingRepository;
  db: AppDatabase | null;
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
  pendingProviderSwitch: string | null;

  loadSettings: () => Promise<void>;
  updateProvider: (provider: string) => Promise<void>;
  completePendingProviderSwitch: () => Promise<void>;
  cancelPendingProviderSwitch: () => void;
  updateModel: (provider: string, model: string) => Promise<void>;
  updatePreferredLanguage: (lang: string) => Promise<void>;
  updateCompactionThresholds: (thresholds: AgentSettings['compactionThresholds']) => Promise<void>;
  updateMemoryRetrievalLimits: (limits: AgentSettings['memoryRetrievalLimits']) => Promise<void>;
  updateSyncPreferences: (prefs: Partial<AgentSettings['syncPreferences']>) => Promise<void>;
  updateMarketplacePreferences: (
    prefs: Partial<AgentSettings['marketplacePreferences']>,
  ) => Promise<void>;
  updateWakeLockPreference: (pref: WakeLockPreference) => Promise<void>;
  updateBridgeCapabilityPreferences: (
    prefs: Partial<BridgeCapabilityPreferences>,
  ) => Promise<void>;
  updateBridgePort: (port: number) => Promise<void>;
  updateBridgeConfiguredByUser: (configured: boolean) => Promise<void>;
  updateBridgeAutoReconnect: (enabled: boolean) => Promise<void>;
  saveProviderApiKey: (vendor: string, apiKey: string) => Promise<void>;
  removeProviderApiKey: (vendor: string) => Promise<void>;
  checkProviderApiKeys: () => Promise<void>;
  exportWorkspace: () => Promise<Blob>;
  importWorkspace: (file: File) => Promise<import('@/lib/workspace/workspace-archive-types').ImportResult>;
}

const VENDORS = ['openai', 'gemini', 'claude'] as const;

export function createSettingsStore(deps: SettingsStoreDeps): StoreApi<SettingsStoreState> {
  const { agentDocumentRepo, secretRepo, bindingRepo, db, idGen, tsGen } = deps;
  const settingsDeps = { agentDocumentRepo, idGen, tsGen };
  const providerDeps = { secretRepo, bindingRepo, idGen, tsGen };

  return createStore<SettingsStoreState>((set, get) => ({
    settings: null,
    loading: false,
    saving: false,
    error: null,
    validationErrors: [],
    providerKeyStatus: {},
    pendingProviderSwitch: null,

    async loadSettings() {
      set({ loading: true, error: null });
      const settings = await loadSettings(settingsDeps);
      set({ settings, loading: false });
    },

    async updateProvider(provider: string) {
      const keyStatus = get().providerKeyStatus;
      const isConfigured = keyStatus[provider] ?? false;

      if (!isConfigured) {
        set({ pendingProviderSwitch: provider });
        return;
      }

      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { defaultProvider: provider });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async completePendingProviderSwitch() {
      const pending = get().pendingProviderSwitch;
      if (!pending) return;

      set({ saving: true, validationErrors: [], pendingProviderSwitch: null });
      try {
        const updated = await updateSettings(settingsDeps, { defaultProvider: pending });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    cancelPendingProviderSwitch() {
      set({ pendingProviderSwitch: null });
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

    async updatePreferredLanguage(lang: string) {
      const isValid = SUPPORTED_LANGUAGES.some((l) => l.code === lang);
      if (!isValid) {
        set({ validationErrors: [`Unsupported language: "${lang}"`] });
        return;
      }
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { preferredLanguage: lang });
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

    async updateWakeLockPreference(pref: WakeLockPreference) {
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { wakeLockPreference: pref });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateBridgeCapabilityPreferences(prefs: Partial<BridgeCapabilityPreferences>) {
      set({ saving: true, validationErrors: [] });
      try {
        const current = get().settings;
        if (!current) return;
        const updated = await updateSettings(settingsDeps, {
          bridgeCapabilityPreferences: { ...current.bridgeCapabilityPreferences, ...prefs },
        });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateBridgePort(port: number) {
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { bridgePort: port });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateBridgeConfiguredByUser(configured: boolean) {
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { bridgeConfiguredByUser: configured });
        set({ settings: updated, saving: false, validationErrors: [] });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ saving: false, validationErrors: [message] });
      }
    },

    async updateBridgeAutoReconnect(enabled: boolean) {
      set({ saving: true, validationErrors: [] });
      try {
        const updated = await updateSettings(settingsDeps, { bridgeAutoReconnect: enabled });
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

    async exportWorkspace() {
      if (!db) throw new Error('Database not available');
      const { exportWorkspace: doExport } = await import('@/lib/workspace/workspace-export-service');
      const { VAULT_DEFAULT_PASSPHRASE } = await import('@/lib/onboarding/onboarding-bootstrap-service');
      return doExport(db, VAULT_DEFAULT_PASSPHRASE);
    },

    async importWorkspace(file: File) {
      if (!db) throw new Error('Database not available');
      const { importWorkspace: doImport } = await import('@/lib/workspace/workspace-import-service');
      return doImport(db, file);
    },
  }));
}
