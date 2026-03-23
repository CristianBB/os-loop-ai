import type { AgentDocumentRepository, SecretRecordRepository } from '@/lib/db/repositories/interfaces';
import type { BootstrapDefinition } from '@/types';
import type { OnboardingStage, OnboardingFlowState } from './onboarding-types';

export async function detectOnboardingStage(
  agentDocRepo: AgentDocumentRepository,
  secretRepo: SecretRecordRepository,
): Promise<OnboardingStage> {
  const docCount = await agentDocRepo.count();
  if (docCount === 0) {
    return 'not_started';
  }

  const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
  if (bootstrapDocs.length === 0) {
    return 'not_started';
  }

  const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
  const flowState = bootstrap.onboardingFlow as Partial<OnboardingFlowState> | undefined;

  if (flowState?.stage === 'environment_initializing') {
    return 'environment_initializing';
  }

  if (flowState?.stage === 'onboarding_complete' && flowState.completedAt) {
    return 'onboarding_complete';
  }

  if (flowState?.stage === 'provider_configured') {
    return 'provider_configured';
  }

  if (flowState?.stage === 'environment_ready' || bootstrap.completed) {
    const allSecrets = await secretRepo.getAll();
    const hasProviderKey = allSecrets.some((s) =>
      s.name.startsWith('provider_') && s.name.endsWith('_api_key'),
    );

    if (hasProviderKey) {
      if (flowState?.completedAt) {
        return 'onboarding_complete';
      }
      return 'provider_configured';
    }

    return 'environment_ready';
  }

  return 'not_started';
}

export function detectBrowserLanguage(): string {
  const languages =
    typeof navigator !== 'undefined' ? navigator.languages : [];
  const primary =
    (languages.length > 0 ? languages[0] : null) ??
    (typeof navigator !== 'undefined' ? navigator.language : '') ??
    '';

  if (!primary) return 'en';

  const code = primary.split('-')[0].toLowerCase();
  return code || 'en';
}
