import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveBinding } from '@/lib/vault/vault-management-service';
import type { CredentialBindingRepository, SecretRecordRepository } from '@/lib/db/repositories/interfaces';
import type { CredentialBinding, SecretRecord, UUIDv7, IsoDateString } from '@/types';
import { createPersistentOAuthTokenStore } from '@/lib/skills/runtime-adapters';
import type { OAuthTokenRepository } from '@/lib/db/repositories/interfaces';

// --- Mock vault unlock service so we control whether vault is locked ---
vi.mock('@/lib/vault/vault-unlock-service', () => {
  let derivedKey: CryptoKey | null = null;
  return {
    getDerivedKey: () => {
      if (!derivedKey) throw new Error('Vault is locked');
      return derivedKey;
    },
    __setDerivedKey: (key: CryptoKey | null) => { derivedKey = key; },
  };
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const unlockMock = await import('@/lib/vault/vault-unlock-service') as any;

function makeSecretRecord(id: string, name: string): SecretRecord {
  return {
    id: id as UUIDv7,
    name,
    encryptedValue: new ArrayBuffer(0),
    iv: new Uint8Array(12),
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
  };
}

function makeBinding(
  id: string,
  secretId: string,
  targetId: string,
  scope: string,
): CredentialBinding {
  return {
    id: id as UUIDv7,
    secretId: secretId as UUIDv7,
    targetType: 'skill',
    targetId,
    scope,
    allowedDomains: [],
    allowedTools: [],
    createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    revokedAt: null,
  };
}

// --- Binding Resolution Tests ---

describe('resolveBinding for OAuth bindings', () => {
  let bindingRepo: CredentialBindingRepository;
  let secretRepo: SecretRecordRepository;
  let aesKey: CryptoKey;

  beforeEach(async () => {
    aesKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    );
    unlockMock.__setDerivedKey(aesKey);

    const bindings: CredentialBinding[] = [];
    const secrets: SecretRecord[] = [];

    bindingRepo = {
      get: vi.fn(async (id) => bindings.find((b) => b.id === id)),
      getAll: vi.fn(async () => bindings),
      put: vi.fn(async (b) => { bindings.push(b as CredentialBinding); return b.id; }),
      bulkPut: vi.fn(async () => []),
      delete: vi.fn(),
      count: vi.fn(async () => bindings.length),
      clear: vi.fn(),
      getBySecretId: vi.fn(async (sid) => bindings.filter((b) => b.secretId === sid)),
      getByTarget: vi.fn(async (type, tid) =>
        bindings.filter((b) => b.targetType === type && b.targetId === tid)),
      getActive: vi.fn(async () => bindings.filter((b) => b.revokedAt === null)),
    };

    secretRepo = {
      get: vi.fn(async (id) => secrets.find((s) => s.id === id)),
      getAll: vi.fn(async () => secrets),
      put: vi.fn(async (s) => { secrets.push(s as SecretRecord); return s.id; }),
      bulkPut: vi.fn(async () => []),
      delete: vi.fn(),
      count: vi.fn(async () => secrets.length),
      clear: vi.fn(),
      getByName: vi.fn(async (name) => secrets.find((s) => s.name === name)),
    };

    // Seed a secret (encrypt a known value)
    const { encrypt } = await import('@/lib/vault/vault-encryption-service');
    const { ciphertext, iv } = await encrypt(aesKey, 'my-client-id-value');
    const secret: SecretRecord = {
      id: 'secret-1' as UUIDv7,
      name: 'google_client_id',
      encryptedValue: ciphertext,
      iv,
      createdAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
      updatedAt: '2026-01-01T00:00:00.000Z' as IsoDateString,
    };
    secrets.push(secret);

    // Seed a binding linking the secret to the skill
    bindings.push(makeBinding('binding-1', 'secret-1', 'skill-abc', 'google_client_id'));
  });

  it('resolves clientIdBinding to the decrypted secret value', async () => {
    const result = await resolveBinding(
      'skill', 'skill-abc', 'google_client_id',
      bindingRepo, secretRepo,
      { targetType: 'skill', targetId: 'skill-abc' },
      () => '2026-01-01T00:00:00.000Z' as IsoDateString,
    );
    expect(result).toBe('my-client-id-value');
  });

  it('throws when vault is locked', async () => {
    unlockMock.__setDerivedKey(null);
    await expect(
      resolveBinding(
        'skill', 'skill-abc', 'google_client_id',
        bindingRepo, secretRepo,
        { targetType: 'skill', targetId: 'skill-abc' },
        () => '2026-01-01T00:00:00.000Z' as IsoDateString,
      ),
    ).rejects.toThrow(/locked/i);
  });

  it('throws when no matching binding exists', async () => {
    await expect(
      resolveBinding(
        'skill', 'skill-xyz', 'nonexistent_binding',
        bindingRepo, secretRepo,
        { targetType: 'skill', targetId: 'skill-xyz' },
        () => '2026-01-01T00:00:00.000Z' as IsoDateString,
      ),
    ).rejects.toThrow(/no active binding/i);
  });
});

// --- Persistent Token Store Scoping Tests ---

describe('persistent OAuth token store skill scoping', () => {
  it('isolates tokens by skill ID', async () => {
    const stored: Record<string, unknown> = {};

    const tokenRepo: OAuthTokenRepository = {
      get: vi.fn(),
      getAll: vi.fn(async () => []),
      put: vi.fn(async (record) => { stored[record.id] = record; return record.id; }),
      bulkPut: vi.fn(async () => []),
      delete: vi.fn(),
      count: vi.fn(async () => 0),
      clear: vi.fn(),
      getBySkillAndProvider: vi.fn(async () => undefined),
      getBySkillId: vi.fn(async () => []),
      deleteBySkillId: vi.fn(),
    };

    const storeA = createPersistentOAuthTokenStore(
      tokenRepo, 'skill-A' as UUIDv7, () => '2026-01-01T00:00:00.000Z' as IsoDateString,
    );
    const storeB = createPersistentOAuthTokenStore(
      tokenRepo, 'skill-B' as UUIDv7, () => '2026-01-01T00:00:00.000Z' as IsoDateString,
    );

    // Store token for skill A — vault key is needed for encryption
    // Since we can't easily mock encryption here, we verify the repo is called with correct IDs
    const putSpy = tokenRepo.put as ReturnType<typeof vi.fn>;

    // Mock getDerivedKey for encryption
    const aesKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'],
    );
    unlockMock.__setDerivedKey(aesKey);

    await storeA.storeToken('google', {
      accessToken: 'token-a', expiresAt: '2026-12-01T00:00:00.000Z' as IsoDateString,
    });
    await storeB.storeToken('google', {
      accessToken: 'token-b', expiresAt: '2026-12-01T00:00:00.000Z' as IsoDateString,
    });

    // Verify different composite keys
    expect(putSpy).toHaveBeenCalledTimes(2);
    const idA = putSpy.mock.calls[0][0].id;
    const idB = putSpy.mock.calls[1][0].id;
    expect(idA).toBe('skill-A:google');
    expect(idB).toBe('skill-B:google');
    expect(idA).not.toBe(idB);
  });
});
