import { describe, it, expect, beforeEach, vi } from 'vitest';
import { runBootstrap } from '@/lib/onboarding/onboarding-bootstrap-service';
import { detectOnboardingStage } from '@/lib/onboarding/onboarding-detection-service';
import { BOOTSTRAP_STEPS } from '@/lib/onboarding/onboarding-types';
import type { BootstrapDefinition, AgentSettings, AgentProfile } from '@/types';
import {
  StubAgentDocumentRepository,
  StubSecretRecordRepository,
  makeIdGen,
  makeTsGen,
} from './onboarding-test-helpers';
import { _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';

describe('runBootstrap', () => {
  let agentDocRepo: StubAgentDocumentRepository;
  let secretRepo: StubSecretRecordRepository;
  let idGen: ReturnType<typeof makeIdGen>;
  let tsGen: ReturnType<typeof makeTsGen>;

  beforeEach(() => {
    agentDocRepo = new StubAgentDocumentRepository();
    secretRepo = new StubSecretRecordRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
    _resetKeyForTesting();
  });

  it('executes all steps and fires progress callback for each', async () => {
    const progress: Array<{ step: number; total: number; label: string }> = [];

    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      (step, total, label) => progress.push({ step, total, label }),
    );

    expect(progress).toHaveLength(BOOTSTRAP_STEPS.length);
    for (let i = 0; i < BOOTSTRAP_STEPS.length; i++) {
      expect(progress[i].step).toBe(i);
      expect(progress[i].total).toBe(BOOTSTRAP_STEPS.length);
      expect(progress[i].label).toBe(BOOTSTRAP_STEPS[i].label);
    }
  });

  it('seeds agent documents into the repository', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      vi.fn(),
    );

    const count = await agentDocRepo.count();
    expect(count).toBe(8);

    const profiles = await agentDocRepo.getByDocumentType('agent_profile');
    expect(profiles).toHaveLength(1);
    expect((profiles[0] as AgentProfile).name).toBe('Loop');
  });

  it('sets the preferred language from browser detection', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'es',
      vi.fn(),
    );

    const settingsDocs = await agentDocRepo.getByDocumentType('agent_settings');
    expect(settingsDocs).toHaveLength(1);
    expect((settingsDocs[0] as AgentSettings).preferredLanguage).toBe('es');
  });

  it('initializes and unlocks the vault', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      vi.fn(),
    );

    const saltRecord = await secretRepo.getByName('__vault_salt__');
    expect(saltRecord).toBeDefined();

    const verificationRecord = await secretRepo.getByName('__vault_verification__');
    expect(verificationRecord).toBeDefined();
  });

  it('marks the onboarding flow stage as environment_ready after completion', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      vi.fn(),
    );

    const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    const flowState = bootstrap.onboardingFlow as Record<string, unknown>;
    expect(flowState.stage).toBe('environment_ready');
    expect(flowState.environmentCompletedAt).toBeDefined();
  });

  it('results in environment_ready when checked with detection service', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      vi.fn(),
    );

    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('environment_ready');
  });

  it('is idempotent when re-run on an already-bootstrapped environment', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      vi.fn(),
    );

    const countBefore = await agentDocRepo.count();

    // Re-run should not fail or double-seed
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      vi.fn(),
    );

    const countAfter = await agentDocRepo.count();
    expect(countAfter).toBe(countBefore);
  });

  it('persists the current bootstrap step for resume capability', async () => {
    const stepsSeen: number[] = [];

    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, idGen, tsGen },
      'en',
      (step) => stepsSeen.push(step),
    );

    // After full completion the step tracking should reflect the last step
    const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    const flowState = bootstrap.onboardingFlow as Record<string, unknown>;
    expect(flowState.currentBootstrapStep).toBe(BOOTSTRAP_STEPS.length - 1);
  });
});
