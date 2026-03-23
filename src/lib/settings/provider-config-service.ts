import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString } from '@/types';
import { MODEL_CATALOG, type ProviderModelConfig, type ProviderVendor } from '@/lib/providers/provider-config';
import { validateModelForProvider, type ValidationResult } from './settings-validation-service';
import { addSecret, updateSecretValue, deleteSecret } from '@/lib/vault/vault-management-service';

export interface ProviderConfigServiceDeps {
  secretRepo: SecretRecordRepository;
  bindingRepo: CredentialBindingRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

const VENDOR_MODEL_PREFIXES: Record<ProviderVendor, string[]> = {
  openai: ['gpt-'],
  gemini: ['gemini-'],
  claude: ['claude-'],
};

export function getSecretNameForProvider(vendor: string): string {
  return `provider_${vendor}_api_key`;
}

export function getModelsForVendor(vendor: string): ProviderModelConfig[] {
  const prefixes = VENDOR_MODEL_PREFIXES[vendor as ProviderVendor];
  if (!prefixes) return [];
  return Object.values(MODEL_CATALOG).filter((m) =>
    prefixes.some((prefix) => m.modelId.startsWith(prefix)),
  );
}

export function validateProviderConfig(
  vendor: string,
  model: string,
  hasApiKey: boolean,
): ValidationResult {
  const errors: string[] = [];

  const modelResult = validateModelForProvider(vendor, model);
  errors.push(...modelResult.errors);

  if (!hasApiKey) {
    errors.push(`API key is required for provider "${vendor}"`);
  }

  return { valid: errors.length === 0, errors };
}

export async function hasProviderApiKey(
  deps: ProviderConfigServiceDeps,
  vendor: string,
): Promise<boolean> {
  const name = getSecretNameForProvider(vendor);
  const record = await deps.secretRepo.getByName(name);
  return record !== undefined;
}

export async function saveProviderApiKey(
  deps: ProviderConfigServiceDeps,
  vendor: string,
  apiKey: string,
): Promise<void> {
  const name = getSecretNameForProvider(vendor);
  const existing = await deps.secretRepo.getByName(name);

  if (existing) {
    await updateSecretValue(existing.id, apiKey, deps.secretRepo, deps.tsGen);
  } else {
    await addSecret(name, apiKey, deps.secretRepo, deps.idGen, deps.tsGen);
  }
}

export async function removeProviderApiKey(
  deps: ProviderConfigServiceDeps,
  vendor: string,
): Promise<void> {
  const name = getSecretNameForProvider(vendor);
  const existing = await deps.secretRepo.getByName(name);
  if (!existing) return;

  await deleteSecret(existing.id, deps.secretRepo, deps.bindingRepo, deps.tsGen);
}
