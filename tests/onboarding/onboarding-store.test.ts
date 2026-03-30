import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { AppDatabase } from '@/lib/db/database';
import { createOnboardingStore } from '@/stores/onboarding-store';
import { createDefaultBootstrapDocuments } from '@/lib/agent/defaults/default-bootstrap-definition';
import type { BootstrapDefinition, UUIDv7, IsoDateString, AgentSettings, EmbeddingProvider } from '@/types';
import {
  StubAgentDocumentRepository,
  StubSecretRecordRepository,
  StubCredentialBindingRepository,
  StubConversationSessionRepository,
  StubConversationMessageRepository,
  makeIdGen,
  makeTsGen,
} from './onboarding-test-helpers';
import { _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';

// Mock the provider validation service
vi.mock('@/lib/onboarding/onboarding-provider-validation-service', () => ({
  validateApiKey: vi.fn().mockResolvedValue({ valid: true, error: null }),
}));

import { validateApiKey } from '@/lib/onboarding/onboarding-provider-validation-service';

const DEFAULT_AGENT_ID = '00000000-0000-7000-8000-000000000001' as UUIDv7;

function createStubEmbeddingProvider(): EmbeddingProvider {
  return {
    model: 'Xenova/all-MiniLM-L6-v2',
    dimensions: 384,
    initialize: async () => {},
    embed: async () => new Float32Array(384).fill(0.1),
    embedBatch: async () => [],
  };
}

function makeDeps() {
  return {
    agentDocumentRepo: new StubAgentDocumentRepository(),
    secretRepo: new StubSecretRecordRepository(),
    bindingRepo: new StubCredentialBindingRepository(),
    sessionRepo: new StubConversationSessionRepository(),
    messageRepo: new StubConversationMessageRepository(),
    db: null as AppDatabase | null, // reset is tested separately with real DB
    embeddingProvider: createStubEmbeddingProvider(),
    stepMinDelayMs: 0,
    agentId: DEFAULT_AGENT_ID,
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  };
}

describe('onboarding-store', () => {
  beforeEach(() => {
    _resetKeyForTesting();
    vi.mocked(validateApiKey).mockResolvedValue({ valid: true, error: null });
  });

  it('starts with not_started stage after detect on empty db', async () => {
    const deps = makeDeps();
    const store = createOnboardingStore(deps);

    await store.getState().detect();
    expect(store.getState().stage).toBe('not_started');
  });

  it('runBootstrap transitions stage to environment_ready', async () => {
    const deps = makeDeps();
    const store = createOnboardingStore(deps);

    // Mock navigator for language detection
    vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' });

    await store.getState().detect();
    await store.getState().runBootstrap();

    expect(store.getState().stage).toBe('environment_ready');
    expect(store.getState().bootstrapError).toBeNull();

    vi.unstubAllGlobals();
  });

  it('runBootstrap updates progress during execution', async () => {
    const deps = makeDeps();
    const store = createOnboardingStore(deps);

    vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' });

    await store.getState().detect();

    const progressSnapshots: Array<{ step: number; label: string }> = [];
    const unsubscribe = store.subscribe((state) => {
      if (state.bootstrapProgress) {
        progressSnapshots.push({
          step: state.bootstrapProgress.step,
          label: state.bootstrapProgress.label,
        });
      }
    });

    await store.getState().runBootstrap();
    unsubscribe();

    expect(progressSnapshots.length).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });

  it('configureProvider validates key and saves it', async () => {
    const deps = makeDeps();
    const store = createOnboardingStore(deps);

    vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' });

    await store.getState().detect();
    await store.getState().runBootstrap();
    await store.getState().configureProvider('openai', 'sk-test-key-12345');

    expect(store.getState().stage).toBe('provider_configured');
    expect(store.getState().providerError).toBeNull();

    // Verify the key was saved
    const secret = await deps.secretRepo.getByName('provider_openai_api_key');
    expect(secret).toBeDefined();

    vi.unstubAllGlobals();
  });

  it('configureProvider sets error when validation fails', async () => {
    vi.mocked(validateApiKey).mockResolvedValue({ valid: false, error: 'Invalid key' });

    const deps = makeDeps();
    const store = createOnboardingStore(deps);

    vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' });

    await store.getState().detect();
    await store.getState().runBootstrap();
    await store.getState().configureProvider('openai', 'sk-bad-key');

    expect(store.getState().stage).toBe('environment_ready');
    expect(store.getState().providerError).toBe('Invalid key');

    vi.unstubAllGlobals();
  });

  it('startFirstChat creates a session and transitions to onboarding_complete', async () => {
    const deps = makeDeps();
    const store = createOnboardingStore(deps);

    vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' });

    await store.getState().detect();
    await store.getState().runBootstrap();
    await store.getState().configureProvider('openai', 'sk-test-key-12345');
    const sessionId = await store.getState().startFirstChat();

    expect(store.getState().stage).toBe('onboarding_complete');
    expect(sessionId).toBeTruthy();

    const session = await deps.sessionRepo.get(sessionId);
    expect(session).toBeDefined();

    vi.unstubAllGlobals();
  });

  it('detect resumes at environment_ready when bootstrap is done but no key', async () => {
    const deps = makeDeps();

    // Pre-seed a bootstrapped environment
    const docs = createDefaultBootstrapDocuments(deps.idGen, deps.tsGen);
    await deps.agentDocumentRepo.bulkPut(docs);
    const bootstrapDocs = await deps.agentDocumentRepo.getByDocumentType('bootstrap_definition');
    const bootstrap = bootstrapDocs[0] as BootstrapDefinition;
    await deps.agentDocumentRepo.put({
      ...bootstrap,
      onboardingFlow: { stage: 'environment_ready', environmentCompletedAt: deps.tsGen() },
      completed: true,
      completedAt: deps.tsGen(),
    });

    const store = createOnboardingStore(deps);
    await store.getState().detect();

    expect(store.getState().stage).toBe('environment_ready');
  });
});
