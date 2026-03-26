import { createStore, type StoreApi } from 'zustand/vanilla';
import type { UUIDv7, IsoDateString, BootstrapDefinition, AgentSettings } from '@/types';
import type {
  AgentDocumentRepository,
  SecretRecordRepository,
  CredentialBindingRepository,
  ConversationSessionRepository,
  ConversationMessageRepository,
} from '@/lib/db/repositories/interfaces';
import type { AppDatabase } from '@/lib/db/database';
import type { EmbeddingProvider } from '@/types';
import type { ProviderVendor } from '@/lib/providers/provider-config';
import type { OnboardingStage } from '@/lib/onboarding/onboarding-types';
import { detectOnboardingStage, detectBrowserLanguage } from '@/lib/onboarding/onboarding-detection-service';
import { runBootstrap } from '@/lib/onboarding/onboarding-bootstrap-service';
import { validateApiKey } from '@/lib/onboarding/onboarding-provider-validation-service';
import { saveProviderApiKey } from '@/lib/settings/provider-config-service';
import { createFirstChat } from '@/lib/onboarding/onboarding-first-chat-service';
import { resetEnvironment } from '@/lib/onboarding/onboarding-reset-service';
import { isVaultUnlocked, unlockVault } from '@/lib/vault/vault-unlock-service';
import { VAULT_DEFAULT_PASSPHRASE } from '@/lib/onboarding/onboarding-bootstrap-service';

export interface OnboardingStoreState {
  stage: OnboardingStage;
  loading: boolean;
  bootstrapProgress: { step: number; total: number; label: string } | null;
  bootstrapError: string | null;
  providerValidating: boolean;
  providerError: string | null;
  detectedLanguage: string;

  detect: () => Promise<void>;
  setDetectedLanguage: (lang: string) => void;
  runBootstrap: () => Promise<void>;
  configureProvider: (vendor: ProviderVendor, apiKey: string) => Promise<void>;
  importWorkspace: (file: File) => Promise<void>;
  startFirstChat: () => Promise<UUIDv7>;
  resetAll: () => Promise<void>;
  retryBootstrap: () => Promise<void>;
}

export interface OnboardingStoreDeps {
  agentDocumentRepo: AgentDocumentRepository;
  secretRepo: SecretRecordRepository;
  bindingRepo: CredentialBindingRepository;
  sessionRepo: ConversationSessionRepository;
  messageRepo: ConversationMessageRepository;
  db: AppDatabase | null;
  embeddingProvider: EmbeddingProvider;
  agentId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  stepMinDelayMs?: number;
}

export function createOnboardingStore(deps: OnboardingStoreDeps): StoreApi<OnboardingStoreState> {
  const {
    agentDocumentRepo,
    secretRepo,
    bindingRepo,
    sessionRepo,
    messageRepo,
    db,
    agentId,
    idGen,
    tsGen,
  } = deps;

  return createStore<OnboardingStoreState>((set, get) => ({
    stage: 'not_started',
    loading: true,
    bootstrapProgress: null,
    bootstrapError: null,
    providerValidating: false,
    providerError: null,
    detectedLanguage: 'en',

    setDetectedLanguage: (lang: string) => {
      set({ detectedLanguage: lang });
    },

    detect: async () => {
      set({ loading: true });
      try {
        const stage = await detectOnboardingStage(agentDocumentRepo, secretRepo);
        const language = detectBrowserLanguage();
        set({ stage, detectedLanguage: language, loading: false });
      } catch {
        set({ stage: 'not_started', loading: false });
      }
    },

    runBootstrap: async () => {
      const language = get().detectedLanguage;
      set({ stage: 'environment_initializing', bootstrapError: null });

      try {
        await runBootstrap(
          { agentDocumentRepo, secretRepo, embeddingProvider: deps.embeddingProvider, idGen, tsGen, stepMinDelayMs: deps.stepMinDelayMs },
          language,
          (step, total, label) => {
            set({ bootstrapProgress: { step, total, label } });
          },
        );
        set({ stage: 'environment_ready', bootstrapProgress: null });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Bootstrap failed';
        set({ bootstrapError: message });
      }
    },

    configureProvider: async (vendor: ProviderVendor, apiKey: string) => {
      set({ providerValidating: true, providerError: null });

      try {
        const result = await validateApiKey(vendor, apiKey);
        if (!result.valid) {
          set({ providerValidating: false, providerError: result.error });
          return;
        }

        // Ensure vault is unlocked (key may be lost due to HMR or page refresh)
        if (!isVaultUnlocked()) {
          await unlockVault(VAULT_DEFAULT_PASSPHRASE, secretRepo);
        }

        await saveProviderApiKey(
          { secretRepo, bindingRepo, idGen, tsGen },
          vendor,
          apiKey,
        );

        // Update agent settings with the selected provider
        const settingsDocs = await agentDocumentRepo.getByDocumentType('agent_settings');
        if (settingsDocs.length > 0) {
          const settings = settingsDocs[0] as AgentSettings;
          await agentDocumentRepo.put({
            ...settings,
            defaultProvider: vendor,
            updatedAt: tsGen(),
          });
        }

        // Update onboarding flow state
        const bootstrapDocs = await agentDocumentRepo.getByDocumentType('bootstrap_definition');
        if (bootstrapDocs.length > 0) {
          const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
          const existing = (bootstrap.onboardingFlow ?? {}) as Record<string, unknown>;
          await agentDocumentRepo.put({
            ...bootstrap,
            onboardingFlow: {
              ...existing,
              stage: 'provider_configured',
              providerConfiguredAt: tsGen(),
              selectedProvider: vendor,
            },
            updatedAt: tsGen(),
          });
        }

        set({ stage: 'provider_configured', providerValidating: false });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Provider configuration failed';
        set({ providerValidating: false, providerError: message });
      }
    },

    startFirstChat: async () => {
      const language = get().detectedLanguage;

      const { sessionId } = await createFirstChat(
        { sessionRepo, messageRepo, idGen, tsGen },
        agentId,
        language,
      );

      // Update onboarding flow to complete
      const bootstrapDocs = await agentDocumentRepo.getByDocumentType('bootstrap_definition');
      if (bootstrapDocs.length > 0) {
        const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
        const existing = (bootstrap.onboardingFlow ?? {}) as Record<string, unknown>;
        await agentDocumentRepo.put({
          ...bootstrap,
          onboardingFlow: {
            ...existing,
            stage: 'onboarding_complete',
            completedAt: tsGen(),
          },
          updatedAt: tsGen(),
        });
      }

      set({ stage: 'onboarding_complete' });
      return sessionId;
    },

    importWorkspace: async (file: File) => {
      if (!db) throw new Error('Database not available');
      const { importWorkspace: doImport } = await import('@/lib/workspace/workspace-import-service');
      const result = await doImport(db, file);
      if (!result.success) {
        throw new Error(result.warnings.join('; ') || 'Import failed');
      }
      // After import, re-detect the onboarding stage from imported data
      await get().detect();
    },

    resetAll: async () => {
      if (db) {
        await resetEnvironment(db);
      }
      set({
        stage: 'not_started',
        loading: false,
        bootstrapProgress: null,
        bootstrapError: null,
        providerError: null,
      });
    },

    retryBootstrap: async () => {
      set({ bootstrapError: null });
      await get().runBootstrap();
    },
  }));
}
