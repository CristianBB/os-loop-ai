import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { AppDatabase } from '@/lib/db/database';
import { DexieOAuthTokenRepository } from '@/lib/db/repositories/oauth-token.repository';
import { createPersistentOAuthTokenStore } from '@/lib/skills/runtime-adapters';
import type { OAuthTokenStore } from '@/lib/skills/host/host-oauth-capability';
import type { SkillOAuthTokenResult, IsoDateString, UUIDv7 } from '@/types';
import * as vaultUnlock from '@/lib/vault/vault-unlock-service';
import * as vaultEncrypt from '@/lib/vault/vault-encryption-service';

let dbCounter = 0;
function uniqueDbName(): string {
  return `test-persistent-oauth-${Date.now()}-${++dbCounter}`;
}

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const tsGen = () => ts;

function makeTokenResult(overrides: Partial<SkillOAuthTokenResult> = {}): SkillOAuthTokenResult {
  return {
    accessToken: 'access-token-123',
    refreshToken: 'refresh-token-456',
    expiresAt: '2099-12-31T23:59:59.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('createPersistentOAuthTokenStore', () => {
  let db: AppDatabase;
  let tokenRepo: DexieOAuthTokenRepository;
  let store: OAuthTokenStore;
  let mockKey: CryptoKey;

  beforeEach(async () => {
    db = new AppDatabase(uniqueDbName());
    tokenRepo = new DexieOAuthTokenRepository(db.oauthTokens);

    // Derive a real CryptoKey for testing
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('test-passphrase'),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    mockKey = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: new Uint8Array(16), iterations: 1, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );

    vi.spyOn(vaultUnlock, 'getDerivedKey').mockReturnValue(mockKey);

    store = createPersistentOAuthTokenStore(tokenRepo, 'skill-1' as UUIDv7, tsGen);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    db.close();
    await db.delete();
  });

  it('stores and retrieves token with encryption round-trip', async () => {
    const token = makeTokenResult();
    await store.storeToken('github', token);

    const retrieved = await store.getToken('github');
    expect(retrieved).not.toBeNull();
    expect(retrieved!.accessToken).toBe('access-token-123');
    expect(retrieved!.refreshToken).toBe('refresh-token-456');
    expect(retrieved!.expiresAt).toBe('2099-12-31T23:59:59.000Z');
  });

  it('returns null when no token stored for provider', async () => {
    const result = await store.getToken('nonexistent');
    expect(result).toBeNull();
  });

  it('returns null when vault is locked on getToken', async () => {
    // Store a token first while vault is unlocked
    await store.storeToken('github', makeTokenResult());

    // Now lock the vault
    vi.spyOn(vaultUnlock, 'getDerivedKey').mockImplementation(() => {
      throw new Error('Vault is locked');
    });

    const result = await store.getToken('github');
    expect(result).toBeNull();
  });

  it('throws when vault is locked on storeToken', async () => {
    vi.spyOn(vaultUnlock, 'getDerivedKey').mockImplementation(() => {
      throw new Error('Vault is locked');
    });

    await expect(store.storeToken('github', makeTokenResult())).rejects.toThrow('Vault is locked');
  });

  it('skill-scoped isolation: different skillIds do not collide', async () => {
    const store2 = createPersistentOAuthTokenStore(tokenRepo, 'skill-2' as UUIDv7, tsGen);

    await store.storeToken('github', makeTokenResult({ accessToken: 'token-skill-1' }));
    await store2.storeToken('github', makeTokenResult({ accessToken: 'token-skill-2' }));

    const result1 = await store.getToken('github');
    const result2 = await store2.getToken('github');
    expect(result1!.accessToken).toBe('token-skill-1');
    expect(result2!.accessToken).toBe('token-skill-2');
  });

  it('overwrites existing token for same provider', async () => {
    await store.storeToken('github', makeTokenResult({ accessToken: 'old-token' }));
    await store.storeToken('github', makeTokenResult({ accessToken: 'new-token' }));

    const result = await store.getToken('github');
    expect(result!.accessToken).toBe('new-token');

    // Should only have one record, not two
    const allRecords = await tokenRepo.getAll();
    const skillRecords = allRecords.filter((r) => r.skillId === ('skill-1' as UUIDv7) && r.providerId === 'github');
    expect(skillRecords).toHaveLength(1);
  });

  it('stores token without refresh token', async () => {
    const token = makeTokenResult({ refreshToken: undefined });
    await store.storeToken('github', token);

    const retrieved = await store.getToken('github');
    expect(retrieved).not.toBeNull();
    expect(retrieved!.accessToken).toBe('access-token-123');
    expect(retrieved!.refreshToken).toBeUndefined();
  });

  it('data is actually encrypted in the database', async () => {
    await store.storeToken('github', makeTokenResult());

    // Read the raw record from the database
    const record = await tokenRepo.getBySkillAndProvider('skill-1' as UUIDv7, 'github');
    expect(record).toBeDefined();

    // The encrypted payload should not contain the plaintext token
    const rawBytes = new TextDecoder().decode(new Uint8Array(record!.encryptedPayload));
    expect(rawBytes).not.toContain('access-token-123');
  });
});
