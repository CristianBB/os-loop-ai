import type { AgentDocumentRepository, SecretRecordRepository } from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString, BootstrapDefinition, AgentSettings, EmbeddingProvider } from '@/types';
import { seedAgent } from '@/lib/agent/services/bootstrap-seeder';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import { setupVault, isVaultInitialized, unlockVault } from '@/lib/vault/vault-unlock-service';
import { BOOTSTRAP_STEPS } from './onboarding-types';

export const VAULT_DEFAULT_PASSPHRASE = 'os-loop-local-default';
export const BOOTSTRAP_STEP_MIN_DELAY_MS = 300;

export interface BootstrapDeps {
  agentDocumentRepo: AgentDocumentRepository;
  secretRepo: SecretRecordRepository;
  embeddingProvider: EmbeddingProvider;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  stepMinDelayMs?: number;
}

export async function runBootstrap(
  deps: BootstrapDeps,
  language: string,
  onProgress: (step: number, total: number, label: string) => void,
): Promise<void> {
  const { agentDocumentRepo, secretRepo, idGen, tsGen } = deps;
  const total = BOOTSTRAP_STEPS.length;

  async function updateFlowState(stepIndex: number, extra: Record<string, unknown> = {}): Promise<void> {
    const bootstrapDocs = await agentDocumentRepo.getByDocumentType('bootstrap_definition');
    if (bootstrapDocs.length === 0) return;
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    const existing = (bootstrap.onboardingFlow ?? {}) as Record<string, unknown>;
    await agentDocumentRepo.put({
      ...bootstrap,
      onboardingFlow: {
        ...existing,
        stage: 'environment_initializing',
        currentBootstrapStep: stepIndex,
        ...extra,
      },
      updatedAt: tsGen(),
    });
  }

  for (let i = 0; i < total; i++) {
    const stepStart = Date.now();
    const step = BOOTSTRAP_STEPS[i];
    onProgress(i, total, step.label);

    // Persist step index for resume (skip before seed since no docs exist yet)
    if (i > 0) {
      await updateFlowState(i);
    }

    switch (step.id) {
      case 'seed_database': {
        const documents = createDefaultBootstrapDocuments(idGen, tsGen);
        await seedAgent(agentDocumentRepo, documents);
        // After seeding, set initial flow state
        await updateFlowState(i);
        break;
      }

      case 'verify_identity': {
        const docs = await agentDocumentRepo.getByDocumentType('agent_profile');
        if (docs.length === 0) throw new Error('Agent profile missing after seed');
        const identityDocs = await agentDocumentRepo.getByDocumentType('identity_definition');
        if (identityDocs.length === 0) throw new Error('Identity definition missing after seed');
        break;
      }

      case 'verify_soul': {
        const docs = await agentDocumentRepo.getByDocumentType('soul_definition');
        if (docs.length === 0) throw new Error('Soul definition missing after seed');
        break;
      }

      case 'verify_user': {
        const docs = await agentDocumentRepo.getByDocumentType('user_model');
        if (docs.length === 0) throw new Error('User model missing after seed');
        break;
      }

      case 'apply_language': {
        const settingsDocs = await agentDocumentRepo.getByDocumentType('agent_settings');
        if (settingsDocs.length > 0) {
          const settings = settingsDocs[0] as AgentSettings;
          await agentDocumentRepo.put({
            ...settings,
            preferredLanguage: language,
            updatedAt: tsGen(),
          });
        }
        break;
      }

      case 'prepare_vault': {
        const initialized = await isVaultInitialized(secretRepo);
        if (!initialized) {
          await setupVault(VAULT_DEFAULT_PASSPHRASE, secretRepo, idGen, tsGen);
        } else {
          await unlockVault(VAULT_DEFAULT_PASSPHRASE, secretRepo);
        }
        break;
      }

      case 'prepare_memory': {
        if (deps.embeddingProvider.initialize) {
          await deps.embeddingProvider.initialize();
        }
        break;
      }

      case 'prepare_skills': {
        // Skill registry is created in providers.tsx at runtime.
        // Acknowledge the default skill installation list from BootstrapDefinition.
        break;
      }

      case 'prepare_marketplace': {
        // Marketplace sources are managed by the skill store.
        // Initial source seeding happens on first skill store load.
        break;
      }

      case 'prepare_scheduler': {
        // Scheduler tables are created by Dexie schema.
        // Reconciler starts in providers.tsx useEffect.
        break;
      }

      case 'finalize': {
        const bootstrapDocs = await agentDocumentRepo.getByDocumentType('bootstrap_definition');
        if (bootstrapDocs.length > 0) {
          const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
          const existing = (bootstrap.onboardingFlow ?? {}) as Record<string, unknown>;
          await agentDocumentRepo.put({
            ...bootstrap,
            onboardingFlow: {
              ...existing,
              stage: 'environment_ready',
              currentBootstrapStep: i,
              environmentCompletedAt: tsGen(),
              detectedLanguage: language,
            },
            completed: true,
            completedAt: tsGen(),
            updatedAt: tsGen(),
          });
        }
        break;
      }
    }

    // Ensure each step is visible for at least the minimum delay
    const minDelay = deps.stepMinDelayMs ?? BOOTSTRAP_STEP_MIN_DELAY_MS;
    const elapsed = Date.now() - stepStart;
    const remaining = minDelay - elapsed;
    if (remaining > 0) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
  }
}
