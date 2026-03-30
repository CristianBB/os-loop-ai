import type { AgentSettings, LlmProvider } from '@/types';
import type { SecretRecordRepository } from '@/lib/db/repositories/interfaces';
import { MODEL_CATALOG, DEFAULT_BASE_URLS, type ProviderVendor } from '@/lib/providers/provider-config';
import type { ProviderConfig } from '@/lib/providers/provider-config';
import { getSecretNameForProvider } from '@/lib/settings/provider-config-service';
import { isVaultUnlocked, unlockVault } from '@/lib/vault/vault-unlock-service';
import { decryptSecret } from '@/lib/vault/vault-management-service';
import { VAULT_DEFAULT_PASSPHRASE } from '@/lib/onboarding/onboarding-bootstrap-service';
import { OpenAiProvider } from '@/lib/providers/openai/openai-provider';
import { ClaudeProvider } from '@/lib/providers/claude/claude-provider';
import { GeminiProvider } from '@/lib/providers/gemini/gemini-provider';
import { LocalFallbackProvider } from './local-fallback-provider';

const SUPPORTED_VENDORS = new Set<string>(['openai', 'gemini', 'claude']);

export async function resolveLlmProvider(
  settings: AgentSettings | null,
  secretRepo: SecretRecordRepository,
): Promise<LlmProvider> {
  if (!settings || !settings.defaultProvider) {
    return new LocalFallbackProvider();
  }

  const vendor = settings.defaultProvider;
  if (!SUPPORTED_VENDORS.has(vendor)) {
    return new LocalFallbackProvider();
  }

  const modelId = settings.defaultModelPerProvider[vendor] ?? settings.model;
  const modelConfig = MODEL_CATALOG[modelId];
  if (!modelConfig) {
    return new LocalFallbackProvider();
  }

  const secretName = getSecretNameForProvider(vendor);
  const secretRecord = await secretRepo.getByName(secretName);
  if (!secretRecord) {
    return new LocalFallbackProvider();
  }

  if (!isVaultUnlocked()) {
    const unlocked = await unlockVault(VAULT_DEFAULT_PASSPHRASE, secretRepo);
    if (!unlocked) {
      return new LocalFallbackProvider();
    }
  }

  const config: ProviderConfig = {
    id: `${vendor}:${modelId}`,
    vendor: vendor as ProviderVendor,
    model: modelConfig,
    apiKeySecretName: secretName,
    baseUrl: DEFAULT_BASE_URLS[vendor as ProviderVendor],
  };

  const getApiKey = () => decryptSecret(secretRecord.id, secretRepo);

  switch (vendor) {
    case 'openai':
      return new OpenAiProvider(config, getApiKey);
    case 'claude':
      return new ClaudeProvider(config, getApiKey);
    case 'gemini':
      return new GeminiProvider(config, getApiKey);
    default:
      return new LocalFallbackProvider();
  }
}
