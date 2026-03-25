import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, makeId, ts } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieSecretRecordRepository,
  DexieCredentialBindingRepository,
} from '@/lib/db/repositories/vault.repository';
import {
  setupVault,
  lockVault,
  _resetKeyForTesting,
} from '@/lib/vault/vault-unlock-service';
import {
  addSecret,
  updateSecretValue,
  deleteSecret,
  listSecrets,
  decryptSecret,
  createBinding,
  revokeBinding,
  listBindingsForSecret,
  listActiveBindings,
  resolveBinding,
} from '@/lib/vault/vault-management-service';
import type { UUIDv7, IsoDateString } from '@/types';

describe('vault-management-service', () => {
  let db: AppDatabase;
  let secretRepo: DexieSecretRecordRepository;
  let bindingRepo: DexieCredentialBindingRepository;
  let idCounter: number;

  const idGen = (): UUIDv7 => makeId(++idCounter);
  const tsGen = (): IsoDateString => ts;

  beforeEach(async () => {
    db = new AppDatabase(uniqueDbName());
    secretRepo = new DexieSecretRecordRepository(db.secretRecords);
    bindingRepo = new DexieCredentialBindingRepository(db.credentialBindings);
    idCounter = 200;
    _resetKeyForTesting();
    await setupVault('test-passphrase', secretRepo, idGen, tsGen);
  });

  afterEach(async () => {
    _resetKeyForTesting();
    db.close();
    await db.delete();
  });

  describe('addSecret', () => {
    it('creates encrypted secret record', async () => {
      const record = await addSecret('My API Key', 'sk-123456', secretRepo, idGen, tsGen);
      expect(record.name).toBe('My API Key');
      expect(record.id).toBeDefined();
      // The stored value must NOT be the plaintext
      const raw = new TextDecoder().decode(record.encryptedValue);
      expect(raw).not.toBe('sk-123456');
    });

    it('stored secret can be decrypted back', async () => {
      const record = await addSecret('Key', 'secret-value', secretRepo, idGen, tsGen);
      const plaintext = await decryptSecret(record.id, secretRepo);
      expect(plaintext).toBe('secret-value');
    });

    it('throws when vault is locked', async () => {
      lockVault();
      await expect(
        addSecret('Key', 'value', secretRepo, idGen, tsGen),
      ).rejects.toThrow('Vault is locked');
    });

    it('auto-suffixes name when duplicate exists', async () => {
      await addSecret('api_key', 'val-1', secretRepo, idGen, tsGen);
      const second = await addSecret('api_key', 'val-2', secretRepo, idGen, tsGen);
      expect(second.name).toBe('api_key-2');
      // Both are retrievable
      const list = await listSecrets(secretRepo);
      const names = list.map((s) => s.name).sort();
      expect(names).toEqual(['api_key', 'api_key-2']);
    });

    it('increments suffix until unique', async () => {
      await addSecret('token', 'v1', secretRepo, idGen, tsGen);
      await addSecret('token', 'v2', secretRepo, idGen, tsGen); // → token-2
      const third = await addSecret('token', 'v3', secretRepo, idGen, tsGen);
      expect(third.name).toBe('token-3');
    });
  });

  describe('updateSecretValue', () => {
    it('re-encrypts with new IV', async () => {
      const record = await addSecret('Key', 'old-value', secretRepo, idGen, tsGen);
      const originalIv = new Uint8Array(record.iv);

      const updated = await updateSecretValue(record.id, 'new-value', secretRepo, tsGen);
      // IV should change
      expect(new Uint8Array(updated.iv)).not.toEqual(originalIv);
      // New value decrypts correctly
      const plaintext = await decryptSecret(record.id, secretRepo);
      expect(plaintext).toBe('new-value');
    });

    it('throws for non-existent secret', async () => {
      await expect(
        updateSecretValue(makeId(999), 'value', secretRepo, tsGen),
      ).rejects.toThrow();
    });

    it('throws when vault is locked', async () => {
      const record = await addSecret('Key', 'value', secretRepo, idGen, tsGen);
      lockVault();
      await expect(
        updateSecretValue(record.id, 'new', secretRepo, tsGen),
      ).rejects.toThrow('Vault is locked');
    });
  });

  describe('deleteSecret', () => {
    it('removes secret from repository', async () => {
      const record = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      await deleteSecret(record.id, secretRepo, bindingRepo, tsGen);
      const found = await secretRepo.get(record.id);
      expect(found).toBeUndefined();
    });

    it('revokes all associated bindings', async () => {
      const record = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      await createBinding(
        { secretId: record.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await createBinding(
        { secretId: record.id, targetType: 'skill', targetId: 's1', scope: 'token', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );

      await deleteSecret(record.id, secretRepo, bindingRepo, tsGen);

      const bindings = await bindingRepo.getBySecretId(record.id);
      expect(bindings.every((b) => b.revokedAt !== null)).toBe(true);
    });

    it('does not throw if secret has no bindings', async () => {
      const record = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      await expect(deleteSecret(record.id, secretRepo, bindingRepo, tsGen)).resolves.not.toThrow();
    });
  });

  describe('listSecrets', () => {
    it('returns metadata without encrypted values', async () => {
      await addSecret('Key A', 'val-a', secretRepo, idGen, tsGen);
      await addSecret('Key B', 'val-b', secretRepo, idGen, tsGen);
      const list = await listSecrets(secretRepo);
      expect(list).toHaveLength(2);
      for (const item of list) {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('name');
        expect(item).toHaveProperty('createdAt');
        expect(item).toHaveProperty('updatedAt');
        // Must NOT have encrypted fields
        expect(item).not.toHaveProperty('encryptedValue');
        expect(item).not.toHaveProperty('iv');
      }
    });

    it('excludes __vault_salt__ and __vault_verification__ records', async () => {
      await addSecret('User Key', 'val', secretRepo, idGen, tsGen);
      const list = await listSecrets(secretRepo);
      expect(list).toHaveLength(1);
      expect(list[0].name).toBe('User Key');
    });

    it('returns empty array when no user secrets exist', async () => {
      const list = await listSecrets(secretRepo);
      expect(list).toHaveLength(0);
    });
  });

  describe('decryptSecret', () => {
    it('returns plaintext for valid secret', async () => {
      const record = await addSecret('Key', 'my-secret-123', secretRepo, idGen, tsGen);
      const plaintext = await decryptSecret(record.id, secretRepo);
      expect(plaintext).toBe('my-secret-123');
    });

    it('throws for non-existent secret', async () => {
      await expect(decryptSecret(makeId(999), secretRepo)).rejects.toThrow();
    });

    it('throws when vault is locked', async () => {
      const record = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      lockVault();
      await expect(decryptSecret(record.id, secretRepo)).rejects.toThrow('Vault is locked');
    });
  });

  describe('createBinding', () => {
    it('creates binding with correct fields', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      const binding = await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 'web-search', scope: 'api_key', allowedDomains: ['https://api.search.com/*'], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      expect(binding.secretId).toBe(secret.id);
      expect(binding.targetType).toBe('tool');
      expect(binding.scope).toBe('api_key');
    });

    it('sets revokedAt to null', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      const binding = await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      expect(binding.revokedAt).toBeNull();
    });

    it('throws if secretId does not exist', async () => {
      await expect(
        createBinding(
          { secretId: makeId(999), targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
          bindingRepo, secretRepo, idGen, tsGen,
        ),
      ).rejects.toThrow();
    });
  });

  describe('revokeBinding', () => {
    it('sets revokedAt timestamp', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      const binding = await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      const revoked = await revokeBinding(binding.id, bindingRepo, tsGen);
      expect(revoked.revokedAt).toBe(ts);
    });

    it('throws for non-existent binding', async () => {
      await expect(revokeBinding(makeId(999), bindingRepo, tsGen)).rejects.toThrow();
    });

    it('throws if already revoked', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      const binding = await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await revokeBinding(binding.id, bindingRepo, tsGen);
      await expect(revokeBinding(binding.id, bindingRepo, tsGen)).rejects.toThrow();
    });
  });

  describe('listBindingsForSecret', () => {
    it('returns all bindings for a secret', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await createBinding(
        { secretId: secret.id, targetType: 'skill', targetId: 's1', scope: 'token', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      const list = await listBindingsForSecret(secret.id, bindingRepo);
      expect(list).toHaveLength(2);
    });

    it('returns empty array for unknown secretId', async () => {
      const list = await listBindingsForSecret(makeId(999), bindingRepo);
      expect(list).toHaveLength(0);
    });
  });

  describe('listActiveBindings', () => {
    it('returns only non-revoked bindings', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      const b1 = await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't2', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await revokeBinding(b1.id, bindingRepo, tsGen);

      const active = await listActiveBindings(bindingRepo);
      expect(active).toHaveLength(1);
      expect(active[0].targetId).toBe('t2');
    });
  });

  describe('resolveBinding', () => {
    it('returns decrypted secret value for valid binding', async () => {
      const secret = await addSecret('Key', 'sk-my-api-key', secretRepo, idGen, tsGen);
      await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 'web-search', scope: 'api_key', allowedDomains: ['https://api.search.com/*'], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      const value = await resolveBinding(
        'tool', 'web-search', 'api_key',
        bindingRepo, secretRepo,
        { targetType: 'tool', targetId: 'web-search', requestDomain: 'https://api.search.com/v1' },
        tsGen,
      );
      expect(value).toBe('sk-my-api-key');
    });

    it('throws when vault is locked', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      lockVault();
      await expect(
        resolveBinding('tool', 't1', 'api_key', bindingRepo, secretRepo, { targetType: 'tool', targetId: 't1' }, tsGen),
      ).rejects.toThrow('Vault is locked');
    });

    it('throws when no matching binding exists', async () => {
      await expect(
        resolveBinding('tool', 'nonexistent', 'api_key', bindingRepo, secretRepo, { targetType: 'tool', targetId: 'nonexistent' }, tsGen),
      ).rejects.toThrow();
    });

    it('throws when binding is revoked', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      const binding = await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await revokeBinding(binding.id, bindingRepo, tsGen);
      await expect(
        resolveBinding('tool', 't1', 'api_key', bindingRepo, secretRepo, { targetType: 'tool', targetId: 't1' }, tsGen),
      ).rejects.toThrow();
    });

    it('throws when domain validation fails', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: ['https://api.safe.com/*'], allowedTools: [] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await expect(
        resolveBinding(
          'tool', 't1', 'api_key',
          bindingRepo, secretRepo,
          { targetType: 'tool', targetId: 't1', requestDomain: 'https://evil.com/steal' },
          tsGen,
        ),
      ).rejects.toThrow();
    });

    it('throws when tool not in allowlist', async () => {
      const secret = await addSecret('Key', 'val', secretRepo, idGen, tsGen);
      await createBinding(
        { secretId: secret.id, targetType: 'tool', targetId: 't1', scope: 'api_key', allowedDomains: [], allowedTools: ['tool-a'] },
        bindingRepo, secretRepo, idGen, tsGen,
      );
      await expect(
        resolveBinding(
          'tool', 't1', 'api_key',
          bindingRepo, secretRepo,
          { targetType: 'tool', targetId: 't1', toolId: 'tool-b' },
          tsGen,
        ),
      ).rejects.toThrow();
    });
  });
});
