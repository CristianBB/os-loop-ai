import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AgentSettings, SecretRecord, UUIDv7, IsoDateString } from '@/types';
import type { SecretRecordRepository } from '@/lib/db/repositories/interfaces';
import { StubSecretRecordRepository } from '../onboarding/onboarding-test-helpers';
import { LocalFallbackProvider } from '@/lib/runtime/local-fallback-provider';

// Mock vault unlock service
vi.mock('@/lib/vault/vault-unlock-service', () => ({
  isVaultUnlocked: vi.fn(() => true),
  unlockVault: vi.fn(async () => true),
  getDerivedKey: vi.fn(() => 'mock-key'),
}));

// Mock vault management service
vi.mock('@/lib/vault/vault-management-service', () => ({
  decryptSecret: vi.fn(async () => 'sk-test-api-key-12345'),
}));

import { resolveLlmProvider } from '@/lib/runtime/resolve-llm-provider';
import { isVaultUnlocked, unlockVault } from '@/lib/vault/vault-unlock-service';
import { OpenAiProvider } from '@/lib/providers/openai/openai-provider';
import { ClaudeProvider } from '@/lib/providers/claude/claude-provider';
import { GeminiProvider } from '@/lib/providers/gemini/gemini-provider';

function makeSettings(overrides: Partial<AgentSettings> = {}): AgentSettings {
  return {
    id: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    documentType: 'agent_settings',
    defaultProvider: 'openai',
    model: 'gpt-4o',
    temperature: 0.7,
    maxTokens: 4096,
    voiceSettings: null,
    compactionThresholds: {
      maxTurns: 40,
      maxTokenBudget: 100000,
      preserveRecentTurns: 12,
    },
    defaultModelPerProvider: { openai: 'gpt-4o' },
    preferredLanguage: 'en',
    memoryRetrievalLimits: { maxResults: 10, minRelevanceScore: 0.6 },
    uiPreferences: { theme: 'system', compactMode: false },
    syncPreferences: { enabled: false, secretSyncPolicy: 'never', syncIntervalMs: 300000, deviceName: null },
    marketplacePreferences: { autoUpdateInstalled: false, allowPrerelease: false },
    createdAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
    version: 1,
    ...overrides,
  };
}

function makeSecretRecord(name: string): SecretRecord {
  return {
    id: '01942e8f-0000-7000-8000-000000009999' as UUIDv7,
    name,
    encryptedValue: new ArrayBuffer(16),
    iv: new Uint8Array(12),
    createdAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
  };
}

describe('resolveLlmProvider', () => {
  let secretRepo: StubSecretRecordRepository;

  beforeEach(() => {
    secretRepo = new StubSecretRecordRepository();
    vi.mocked(isVaultUnlocked).mockReturnValue(true);
  });

  it('returns LocalFallbackProvider when settings is null', async () => {
    const provider = await resolveLlmProvider(null, secretRepo);
    expect(provider).toBeInstanceOf(LocalFallbackProvider);
  });

  it('returns LocalFallbackProvider when defaultProvider is empty', async () => {
    const settings = makeSettings({ defaultProvider: '' });
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(LocalFallbackProvider);
  });

  it('returns LocalFallbackProvider when model not in catalog', async () => {
    const settings = makeSettings({
      defaultProvider: 'openai',
      defaultModelPerProvider: { openai: 'nonexistent-model' },
      model: 'nonexistent-model',
    });
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(LocalFallbackProvider);
  });

  it('returns LocalFallbackProvider when no API key secret exists', async () => {
    const settings = makeSettings({ defaultProvider: 'openai' });
    // Don't add any secret to the repo
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(LocalFallbackProvider);
  });

  it('returns LocalFallbackProvider when vault is locked and cannot be unlocked', async () => {
    vi.mocked(isVaultUnlocked).mockReturnValue(false);
    vi.mocked(unlockVault).mockResolvedValue(false);
    const settings = makeSettings({ defaultProvider: 'openai' });
    await secretRepo.put(makeSecretRecord('provider_openai_api_key'));
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(LocalFallbackProvider);
  });

  it('auto-unlocks vault and returns real provider when vault was locked', async () => {
    vi.mocked(isVaultUnlocked).mockReturnValue(false);
    vi.mocked(unlockVault).mockResolvedValue(true);
    const settings = makeSettings({
      defaultProvider: 'openai',
      defaultModelPerProvider: { openai: 'gpt-4o' },
    });
    await secretRepo.put(makeSecretRecord('provider_openai_api_key'));
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(OpenAiProvider);
  });

  it('returns OpenAiProvider when vendor is openai and configured', async () => {
    const settings = makeSettings({
      defaultProvider: 'openai',
      defaultModelPerProvider: { openai: 'gpt-4o' },
    });
    await secretRepo.put(makeSecretRecord('provider_openai_api_key'));
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(OpenAiProvider);
  });

  it('returns ClaudeProvider when vendor is claude and configured', async () => {
    const settings = makeSettings({
      defaultProvider: 'claude',
      defaultModelPerProvider: { claude: 'claude-sonnet-4-20250514' },
    });
    await secretRepo.put(makeSecretRecord('provider_claude_api_key'));
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(ClaudeProvider);
  });

  it('returns GeminiProvider when vendor is gemini and configured', async () => {
    const settings = makeSettings({
      defaultProvider: 'gemini',
      defaultModelPerProvider: { gemini: 'gemini-1.5-pro' },
    });
    await secretRepo.put(makeSecretRecord('provider_gemini_api_key'));
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(GeminiProvider);
  });

  it('uses settings.model when defaultModelPerProvider has no entry for vendor', async () => {
    const settings = makeSettings({
      defaultProvider: 'openai',
      defaultModelPerProvider: {},
      model: 'gpt-4o',
    });
    await secretRepo.put(makeSecretRecord('provider_openai_api_key'));
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(OpenAiProvider);
  });

  it('returns LocalFallbackProvider for unknown vendor', async () => {
    const settings = makeSettings({ defaultProvider: 'unknown-vendor' });
    const provider = await resolveLlmProvider(settings, secretRepo);
    expect(provider).toBeInstanceOf(LocalFallbackProvider);
  });
});
