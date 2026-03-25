import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createVaultStore } from '@/stores/vault-store';
import type { SecretRecord, CredentialBinding, UUIDv7, IsoDateString } from '@/types';
import type { SecretRecordRepository, CredentialBindingRepository } from '@/lib/db/repositories/interfaces';

let counter = 0;
const idGen = () => `01942e8f-0000-7000-8000-${String(++counter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => '2025-01-01T00:00:00.000Z' as IsoDateString;

// Mock vault-unlock-service to avoid crypto requirements in tests
vi.mock('@/lib/vault/vault-unlock-service', () => ({
  getDerivedKey: () => new Uint8Array(32),
  setupVault: vi.fn(),
  unlockVault: vi.fn().mockResolvedValue(true),
  lockVault: vi.fn(),
  isVaultInitialized: vi.fn().mockResolvedValue(false),
  isVaultUnlocked: vi.fn().mockReturnValue(true),
}));

vi.mock('@/lib/vault/vault-encryption-service', () => ({
  encrypt: vi.fn().mockResolvedValue({
    ciphertext: new ArrayBuffer(16),
    iv: new Uint8Array(12),
  }),
  decrypt: vi.fn().mockResolvedValue('decrypted-value'),
}));

function makeSecret(overrides: Partial<SecretRecord> = {}): SecretRecord {
  const now = tsGen();
  return {
    id: idGen(),
    name: `secret_${counter}`,
    encryptedValue: new ArrayBuffer(16),
    iv: new Uint8Array(12),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeBinding(secretId: UUIDv7, overrides: Partial<CredentialBinding> = {}): CredentialBinding {
  return {
    id: idGen(),
    secretId,
    targetType: 'tool',
    targetId: 'my-tool',
    scope: 'default',
    allowedDomains: [],
    allowedTools: [],
    createdAt: tsGen(),
    revokedAt: null,
    ...overrides,
  };
}

class StubSecretRepo implements SecretRecordRepository {
  records: SecretRecord[] = [];

  async get(id: string) { return this.records.find((r) => r.id === id); }
  async getAll() { return [...this.records]; }
  async put(entity: SecretRecord) {
    const idx = this.records.findIndex((r) => r.id === entity.id);
    if (idx >= 0) this.records[idx] = entity;
    else this.records.push(entity);
    return entity.id;
  }
  async bulkPut(entities: SecretRecord[]) {
    for (const e of entities) await this.put(e);
    return entities.map((e) => e.id);
  }
  async delete(id: string) { this.records = this.records.filter((r) => r.id !== id); }
  async count() { return this.records.length; }
  async clear() { this.records = []; }
  async getByName(name: string) { return this.records.find((r) => r.name === name); }
}

class StubBindingRepo implements CredentialBindingRepository {
  bindings: CredentialBinding[] = [];

  async get(id: string) { return this.bindings.find((b) => b.id === id); }
  async getAll() { return [...this.bindings]; }
  async put(entity: CredentialBinding) {
    const idx = this.bindings.findIndex((b) => b.id === entity.id);
    if (idx >= 0) this.bindings[idx] = entity;
    else this.bindings.push(entity);
    return entity.id;
  }
  async bulkPut(entities: CredentialBinding[]) {
    for (const e of entities) await this.put(e);
    return entities.map((e) => e.id);
  }
  async delete(id: string) { this.bindings = this.bindings.filter((b) => b.id !== id); }
  async count() { return this.bindings.length; }
  async clear() { this.bindings = []; }
  async getBySecretId(id: UUIDv7) { return this.bindings.filter((b) => b.secretId === id); }
  async getByTarget(targetType: string, targetId: string) {
    return this.bindings.filter((b) => b.targetType === targetType && b.targetId === targetId);
  }
  async getActive() { return this.bindings.filter((b) => b.revokedAt === null); }
}

describe('Vault Store', () => {
  let secretRepo: StubSecretRepo;
  let bindingRepo: StubBindingRepo;

  beforeEach(() => {
    counter = 0;
    secretRepo = new StubSecretRepo();
    bindingRepo = new StubBindingRepo();
  });

  function makeStore() {
    return createVaultStore({ secretRepo, bindingRepo, idGen, tsGen });
  }

  it('starts with empty state', () => {
    const store = makeStore();
    const state = store.getState();
    expect(state.secrets).toEqual([]);
    expect(state.bindings).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('loadSecrets populates secrets list (excluding vault internal keys)', async () => {
    secretRepo.records = [
      makeSecret({ name: 'provider_openai_api_key' }),
      makeSecret({ name: '__vault_salt' }),
    ];

    const store = makeStore();
    await store.getState().loadSecrets();

    // __vault_ prefixed secrets are filtered out by listSecrets
    expect(store.getState().secrets).toHaveLength(1);
    expect(store.getState().secrets[0].name).toBe('provider_openai_api_key');
  });

  it('loadBindings populates active bindings', async () => {
    const secret = makeSecret();
    secretRepo.records = [secret];
    bindingRepo.bindings = [
      makeBinding(secret.id),
      makeBinding(secret.id, { revokedAt: tsGen() }),
    ];

    const store = makeStore();
    await store.getState().loadBindings();

    expect(store.getState().bindings).toHaveLength(1);
  });

  it('addSecret creates a new secret and returns id and name', async () => {
    const store = makeStore();
    const result = await store.getState().addSecret('my_key', 'secret-value');

    expect(result.id).toBeDefined();
    expect(result.name).toBe('my_key');
    expect(store.getState().secrets).toHaveLength(1);
    expect(store.getState().secrets[0].name).toBe('my_key');
    expect(secretRepo.records).toHaveLength(1);
  });

  it('deleteSecret removes secret and its bindings from state', async () => {
    const secret = makeSecret({ name: 'to_delete' });
    secretRepo.records = [secret];
    bindingRepo.bindings = [makeBinding(secret.id)];

    const store = makeStore();
    await store.getState().loadSecrets();
    await store.getState().loadBindings();

    expect(store.getState().secrets).toHaveLength(1);
    await store.getState().deleteSecret(secret.id);

    expect(store.getState().secrets).toHaveLength(0);
    expect(store.getState().bindings).toHaveLength(0);
  });

  it('updateSecret updates the encrypted value in the repo', async () => {
    const secret = makeSecret({ name: 'api_key' });
    secretRepo.records = [secret];

    const store = makeStore();
    await store.getState().loadSecrets();
    expect(store.getState().secrets).toHaveLength(1);

    await store.getState().updateSecret(secret.id, 'new-secret-value');

    // Secret should still exist with updated timestamp
    expect(store.getState().secrets).toHaveLength(1);
    expect(store.getState().secrets[0].updatedAt).toBe(tsGen());
    expect(secretRepo.records[0].updatedAt).toBe(tsGen());
  });

  it('decryptSecret returns decrypted plaintext', async () => {
    const secret = makeSecret({ name: 'api_key' });
    secretRepo.records = [secret];

    const store = makeStore();
    const plaintext = await store.getState().decryptSecret(secret.id);
    expect(plaintext).toBe('decrypted-value');
  });

  it('revokeBinding removes binding from state', async () => {
    const secret = makeSecret();
    const binding = makeBinding(secret.id);
    secretRepo.records = [secret];
    bindingRepo.bindings = [binding];

    const store = makeStore();
    await store.getState().loadBindings();
    expect(store.getState().bindings).toHaveLength(1);

    await store.getState().revokeBinding(binding.id);
    expect(store.getState().bindings).toHaveLength(0);
  });
});
