import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getSecretNameForProvider,
  getModelsForVendor,
  validateProviderConfig,
  saveProviderApiKey,
  hasProviderApiKey,
  removeProviderApiKey,
} from '@/lib/settings/provider-config-service';
import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import type { SecretRecord, CredentialBinding, UUIDv7, IsoDateString } from '@/types';
import { makeIdGen, makeTsGen } from './settings-test-helpers';
import { setupVault, _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';

// Stub SecretRecordRepository
class StubSecretRecordRepository implements SecretRecordRepository {
  private store = new Map<string, SecretRecord>();

  async get(id: string): Promise<SecretRecord | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<SecretRecord[]> {
    return [...this.store.values()];
  }
  async put(entity: SecretRecord): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: SecretRecord[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getByName(name: string): Promise<SecretRecord | undefined> {
    return [...this.store.values()].find((s) => s.name === name);
  }
}

class StubCredentialBindingRepository implements CredentialBindingRepository {
  private store = new Map<string, CredentialBinding>();

  async get(id: string): Promise<CredentialBinding | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<CredentialBinding[]> {
    return [...this.store.values()];
  }
  async put(entity: CredentialBinding): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: CredentialBinding[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getBySecretId(id: UUIDv7): Promise<CredentialBinding[]> {
    return [...this.store.values()].filter((b) => b.secretId === id);
  }
  async getByTarget(targetType: string, targetId: string): Promise<CredentialBinding[]> {
    return [...this.store.values()].filter(
      (b) => b.targetType === targetType && b.targetId === targetId,
    );
  }
  async getActive(): Promise<CredentialBinding[]> {
    return [...this.store.values()].filter((b) => b.revokedAt === null);
  }
}

describe('getSecretNameForProvider', () => {
  it('returns conventional name for openai', () => {
    expect(getSecretNameForProvider('openai')).toBe('provider_openai_api_key');
  });

  it('returns conventional name for gemini', () => {
    expect(getSecretNameForProvider('gemini')).toBe('provider_gemini_api_key');
  });
});

describe('getModelsForVendor', () => {
  it('returns openai models for openai', () => {
    const models = getModelsForVendor('openai');
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.modelId.startsWith('gpt-'))).toBe(true);
  });

  it('returns gemini models for gemini', () => {
    const models = getModelsForVendor('gemini');
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.modelId.startsWith('gemini-'))).toBe(true);
  });

  it('returns claude models for claude', () => {
    const models = getModelsForVendor('claude');
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.modelId.startsWith('claude-'))).toBe(true);
  });

  it('returns empty array for unknown vendor', () => {
    const models = getModelsForVendor('unknown');
    expect(models).toEqual([]);
  });
});

describe('validateProviderConfig', () => {
  it('validates openai with valid model and key', () => {
    const result = validateProviderConfig('openai', 'gpt-5.4', true);
    expect(result.valid).toBe(true);
  });

  it('fails openai without API key', () => {
    const result = validateProviderConfig('openai', 'gpt-5.4', false);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('fails openai with gemini model', () => {
    const result = validateProviderConfig('openai', 'gemini-2.5-pro', true);
    expect(result.valid).toBe(false);
  });

  it('validates gemini with valid model and key', () => {
    const result = validateProviderConfig('gemini', 'gemini-2.5-pro', true);
    expect(result.valid).toBe(true);
  });

  it('fails gemini without API key', () => {
    const result = validateProviderConfig('gemini', 'gemini-2.5-flash', false);
    expect(result.valid).toBe(false);
  });
});

describe('provider API key management', () => {
  let secretRepo: StubSecretRecordRepository;
  let bindingRepo: StubCredentialBindingRepository;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;

  beforeEach(async () => {
    _resetKeyForTesting();
    secretRepo = new StubSecretRecordRepository();
    bindingRepo = new StubCredentialBindingRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
    await setupVault('test-passphrase', secretRepo, idGen, tsGen);
  });

  afterEach(() => {
    _resetKeyForTesting();
  });

  const deps = () => ({ secretRepo, bindingRepo, idGen, tsGen });

  it('hasProviderApiKey returns false when no key exists', async () => {
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(false);
  });

  it('saveProviderApiKey stores a secret record', async () => {
    await saveProviderApiKey(deps(), 'openai', 'sk-test-key-123');
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(true);
  });

  it('saveProviderApiKey updates existing secret when called twice', async () => {
    const countBefore = await secretRepo.count();
    await saveProviderApiKey(deps(), 'openai', 'sk-key-1');
    await saveProviderApiKey(deps(), 'openai', 'sk-key-2');
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(true);
    // Should only add 1 new record beyond the vault internal records
    expect(await secretRepo.count()).toBe(countBefore + 1);
  });

  it('removeProviderApiKey removes the secret', async () => {
    await saveProviderApiKey(deps(), 'openai', 'sk-test-key');
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(true);

    await removeProviderApiKey(deps(), 'openai');
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(false);
  });

  it('removeProviderApiKey is a no-op when no key exists', async () => {
    await expect(removeProviderApiKey(deps(), 'openai')).resolves.not.toThrow();
  });
});
