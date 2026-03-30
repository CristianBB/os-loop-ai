import { describe, it, expect, beforeEach, vi } from 'vitest';
import { runBootstrap } from '@/lib/onboarding/onboarding-bootstrap-service';
import { detectOnboardingStage } from '@/lib/onboarding/onboarding-detection-service';
import { BOOTSTRAP_STEPS } from '@/lib/onboarding/onboarding-types';
import type { BootstrapDefinition, AgentSettings, AgentProfile, EmbeddingProvider } from '@/types';
import {
  StubAgentDocumentRepository,
  StubSecretRecordRepository,
  makeIdGen,
  makeTsGen,
} from './onboarding-test-helpers';
import { _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';

function createMockEmbeddingProvider(): EmbeddingProvider & { initialize: ReturnType<typeof vi.fn> } {
  return {
    model: 'Xenova/all-MiniLM-L6-v2',
    dimensions: 384,
    initialize: vi.fn().mockResolvedValue(undefined),
    embed: vi.fn().mockResolvedValue(new Float32Array(384).fill(0.1)),
    embedBatch: vi.fn().mockResolvedValue([]),
  };
}

describe('runBootstrap', () => {
  let agentDocRepo: StubAgentDocumentRepository;
  let secretRepo: StubSecretRecordRepository;
  let embeddingProvider: ReturnType<typeof createMockEmbeddingProvider>;
  let idGen: ReturnType<typeof makeIdGen>;
  let tsGen: ReturnType<typeof makeTsGen>;

  beforeEach(() => {
    agentDocRepo = new StubAgentDocumentRepository();
    secretRepo = new StubSecretRecordRepository();
    embeddingProvider = createMockEmbeddingProvider();
    idGen = makeIdGen();
    tsGen = makeTsGen();
    _resetKeyForTesting();
  });

  it('executes all steps and fires progress callback for each', async () => {
    const progress: Array<{ step: number; total: number; label: string }> = [];

    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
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
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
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
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
      'es',
      vi.fn(),
    );

    const settingsDocs = await agentDocRepo.getByDocumentType('agent_settings');
    expect(settingsDocs).toHaveLength(1);
    expect((settingsDocs[0] as AgentSettings).preferredLanguage).toBe('es');
  });

  it('initializes and unlocks the vault', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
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
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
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
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
      'en',
      vi.fn(),
    );

    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('environment_ready');
  });

  it('is idempotent when re-run on an already-bootstrapped environment', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
      'en',
      vi.fn(),
    );

    const countBefore = await agentDocRepo.count();

    // Re-run should not fail or double-seed
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
      'en',
      vi.fn(),
    );

    const countAfter = await agentDocRepo.count();
    expect(countAfter).toBe(countBefore);
  });

  it('enforces minimum step delay for visual pacing', async () => {
    const start = Date.now();

    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 50 },
      'en',
      vi.fn(),
    );

    const elapsed = Date.now() - start;
    // 11 steps × 50ms = 550ms minimum
    expect(elapsed).toBeGreaterThanOrEqual(500);
  });

  it('eagerly initializes the embedding provider during prepare_memory step', async () => {
    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
      'en',
      vi.fn(),
    );

    expect(embeddingProvider.initialize).toHaveBeenCalledTimes(1);
  });

  it('persists the current bootstrap step for resume capability', async () => {
    const stepsSeen: number[] = [];

    await runBootstrap(
      { agentDocumentRepo: agentDocRepo, secretRepo, embeddingProvider, idGen, tsGen, stepMinDelayMs: 0 },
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
