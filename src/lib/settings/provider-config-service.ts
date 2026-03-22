import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString } from '@/types';
import { MODEL_CATALOG, type ProviderModelConfig, type ProviderVendor } from '@/lib/providers/provider-config';
import { validateModelForProvider, type ValidationResult } from './settings-validation-service';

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
  const now = deps.tsGen();
  const encoder = new TextEncoder();
  const encoded = encoder.encode(apiKey);

  if (existing) {
    await deps.secretRepo.put({
      ...existing,
      encryptedValue: encoded.buffer as ArrayBuffer,
      iv: new Uint8Array(12),
      updatedAt: now,
    });
  } else {
    const id = deps.idGen();
    await deps.secretRepo.put({
      id,
      name,
      encryptedValue: encoded.buffer as ArrayBuffer,
      iv: new Uint8Array(12),
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function removeProviderApiKey(
  deps: ProviderConfigServiceDeps,
  vendor: string,
): Promise<void> {
  const name = getSecretNameForProvider(vendor);
  const existing = await deps.secretRepo.getByName(name);
  if (!existing) return;

  const bindings = await deps.bindingRepo.getBySecretId(existing.id);
  const now = deps.tsGen();
  for (const binding of bindings) {
    if (binding.revokedAt === null) {
      await deps.bindingRepo.put({ ...binding, revokedAt: now });
    }
  }
  await deps.secretRepo.delete(existing.id);
}
