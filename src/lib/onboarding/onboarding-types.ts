export type OnboardingStage =
  | 'not_started'
  | 'environment_initializing'
  | 'environment_ready'
  | 'provider_configured'
  | 'onboarding_complete';

export interface OnboardingFlowState {
  stage: OnboardingStage;
  startedAt: string | null;
  environmentCompletedAt: string | null;
  providerConfiguredAt: string | null;
  completedAt: string | null;
  detectedLanguage: string;
  selectedProvider: string | null;
  currentBootstrapStep: number | null;
}

export interface BootstrapStepDef {
  id: string;
  label: string;
}

export const BOOTSTRAP_STEPS: BootstrapStepDef[] = [
  { id: 'seed_database', label: 'Setting up local storage' },
  { id: 'verify_identity', label: 'Establishing agent identity' },
  { id: 'verify_soul', label: 'Loading personality model' },
  { id: 'verify_user', label: 'Personalizing your experience' },
  { id: 'apply_language', label: 'Detecting language preferences' },
  { id: 'prepare_vault', label: 'Securing your private vault' },
  { id: 'prepare_memory', label: 'Initializing memory systems' },
  { id: 'prepare_skills', label: 'Loading available skills' },
  { id: 'prepare_marketplace', label: 'Connecting skill marketplace' },
  { id: 'prepare_scheduler', label: 'Starting task scheduler' },
  { id: 'finalize', label: 'Running final checks' },
];

export function createInitialFlowState(language: string): OnboardingFlowState {
  return {
    stage: 'not_started',
    startedAt: null,
    environmentCompletedAt: null,
    providerConfiguredAt: null,
    completedAt: null,
    detectedLanguage: language,
    selectedProvider: null,
    currentBootstrapStep: null,
  };
}
