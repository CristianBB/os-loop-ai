import { describe, it, expect, vi, beforeEach } from 'vitest';
import { detectOnboardingStage, detectBrowserLanguage } from '@/lib/onboarding/onboarding-detection-service';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import type { BootstrapDefinition, IsoDateString, UUIDv7 } from '@/types';
import {
  StubAgentDocumentRepository,
  StubSecretRecordRepository,
  makeIdGen,
  makeTsGen,
} from './onboarding-test-helpers';

describe('detectOnboardingStage', () => {
  let agentDocRepo: StubAgentDocumentRepository;
  let secretRepo: StubSecretRecordRepository;
  const idGen = makeIdGen();
  const tsGen = makeTsGen();

  beforeEach(() => {
    agentDocRepo = new StubAgentDocumentRepository();
    secretRepo = new StubSecretRecordRepository();
  });

  it('returns not_started when DB is empty', async () => {
    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('not_started');
  });

  it('returns environment_initializing when stage is persisted as such', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await agentDocRepo.bulkPut(docs);

    const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    await agentDocRepo.put({
      ...bootstrap,
      onboardingFlow: { stage: 'environment_initializing', currentBootstrapStep: 3 },
      completed: false,
    });

    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('environment_initializing');
  });

  it('returns environment_ready when seeded but no provider key', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await agentDocRepo.bulkPut(docs);

    const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    await agentDocRepo.put({
      ...bootstrap,
      onboardingFlow: { stage: 'environment_ready', environmentCompletedAt: tsGen() },
      completed: true,
      completedAt: tsGen(),
    });

    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('environment_ready');
  });

  it('returns provider_configured when provider key exists but onboarding not complete', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await agentDocRepo.bulkPut(docs);

    const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    await agentDocRepo.put({
      ...bootstrap,
      onboardingFlow: {
        stage: 'provider_configured',
        providerConfiguredAt: tsGen(),
        selectedProvider: 'openai',
      },
      completed: true,
      completedAt: tsGen(),
    });

    await secretRepo.put({
      id: idGen(),
      name: 'provider_openai_api_key',
      encryptedValue: new ArrayBuffer(16),
      iv: new Uint8Array(12),
      createdAt: tsGen(),
      updatedAt: tsGen(),
    });

    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('provider_configured');
  });

  it('returns onboarding_complete when completedAt is set in flow state', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await agentDocRepo.bulkPut(docs);

    const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    await agentDocRepo.put({
      ...bootstrap,
      onboardingFlow: {
        stage: 'onboarding_complete',
        completedAt: tsGen(),
        selectedProvider: 'openai',
      },
      completed: true,
      completedAt: tsGen(),
    });

    await secretRepo.put({
      id: idGen(),
      name: 'provider_openai_api_key',
      encryptedValue: new ArrayBuffer(16),
      iv: new Uint8Array(12),
      createdAt: tsGen(),
      updatedAt: tsGen(),
    });

    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('onboarding_complete');
  });

  it('returns not_started for legacy DB with bootstrap completed but no onboardingFlow stage', async () => {
    const docs = createDefaultBootstrapDocuments(idGen, tsGen);
    await agentDocRepo.bulkPut(docs);

    // Legacy seedAgent marks bootstrap as completed but doesn't set onboardingFlow.stage
    const bootstrapDocs = await agentDocRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    await agentDocRepo.put({
      ...bootstrap,
      completed: true,
      completedAt: tsGen(),
    });

    const stage = await detectOnboardingStage(agentDocRepo, secretRepo);
    expect(stage).toBe('not_started');
  });
});

describe('detectBrowserLanguage', () => {
  it('returns the 2-letter code from navigator.languages', () => {
    vi.stubGlobal('navigator', { languages: ['es-MX', 'en-US'], language: 'es-MX' });
    expect(detectBrowserLanguage()).toBe('es');
    vi.unstubAllGlobals();
  });

  it('falls back to navigator.language when languages is empty', () => {
    vi.stubGlobal('navigator', { languages: [], language: 'fr-FR' });
    expect(detectBrowserLanguage()).toBe('fr');
    vi.unstubAllGlobals();
  });

  it('returns en as the ultimate fallback', () => {
    vi.stubGlobal('navigator', { languages: [], language: '' });
    expect(detectBrowserLanguage()).toBe('en');
    vi.unstubAllGlobals();
  });

  it('handles navigator.languages with a plain 2-letter code', () => {
    vi.stubGlobal('navigator', { languages: ['de'], language: 'de' });
    expect(detectBrowserLanguage()).toBe('de');
    vi.unstubAllGlobals();
  });
});
