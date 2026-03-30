import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  saveProviderApiKey,
  hasProviderApiKey,
  removeProviderApiKey,
} from '@/lib/settings/provider-config-service';
import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';
import type { SecretRecord, CredentialBinding, UUIDv7, IsoDateString } from '@/types';
import { makeIdGen, makeTsGen } from './settings-test-helpers';
import { setupVault, lockVault, _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';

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

describe('provider API key vault encryption', () => {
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

    // Setup and unlock the vault so encryption is available
    await setupVault('test-passphrase', secretRepo, idGen, tsGen);
  });

  afterEach(() => {
    _resetKeyForTesting();
  });

  const deps = () => ({ secretRepo, bindingRepo, idGen, tsGen });

  it('stores encrypted data, not plaintext bytes', async () => {
    const apiKey = 'sk-test-secret-key-12345';
    await saveProviderApiKey(deps(), 'openai', apiKey);

    const record = await secretRepo.getByName('provider_openai_api_key');
    expect(record).toBeDefined();

    // The stored encryptedValue should NOT be the raw UTF-8 encoding of the key
    const rawBytes = new TextEncoder().encode(apiKey);
    const storedBytes = new Uint8Array(record!.encryptedValue);
    expect(storedBytes.length).not.toBe(rawBytes.length);
  });

  it('stores a non-zero IV', async () => {
    await saveProviderApiKey(deps(), 'openai', 'sk-test-key');

    const record = await secretRepo.getByName('provider_openai_api_key');
    expect(record).toBeDefined();

    // IV should not be all zeros
    const ivAllZeros = record!.iv.every((b) => b === 0);
    expect(ivAllZeros).toBe(false);
  });

  it('throws when vault is locked', async () => {
    lockVault();

    await expect(
      saveProviderApiKey(deps(), 'openai', 'sk-test-key'),
    ).rejects.toThrow('Vault is locked');
  });

  it('saves and can verify key exists after encryption', async () => {
    await saveProviderApiKey(deps(), 'openai', 'sk-encrypted-key');
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(true);
  });

  it('updates existing encrypted secret on second save', async () => {
    await saveProviderApiKey(deps(), 'openai', 'sk-key-v1');
    await saveProviderApiKey(deps(), 'openai', 'sk-key-v2');

    // Should still only be one secret record for this provider
    // (plus the 2 vault internal records from setupVault)
    const allRecords = await secretRepo.getAll();
    const providerRecords = allRecords.filter((r) => r.name === 'provider_openai_api_key');
    expect(providerRecords).toHaveLength(1);
  });

  it('removes encrypted secret', async () => {
    await saveProviderApiKey(deps(), 'openai', 'sk-test-key');
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(true);

    await removeProviderApiKey(deps(), 'openai');
    expect(await hasProviderApiKey(deps(), 'openai')).toBe(false);
  });
});
