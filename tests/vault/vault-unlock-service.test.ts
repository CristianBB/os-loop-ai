import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, makeId, ts } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSecretRecordRepository } from '@/lib/db/repositories/vault.repository';
import {
  isVaultInitialized,
  setupVault,
  unlockVault,
  lockVault,
  isVaultUnlocked,
  getDerivedKey,
  _resetKeyForTesting,
} from '@/lib/vault/vault-unlock-service';
import type { UUIDv7, IsoDateString } from '@/types';

describe('vault-unlock-service', () => {
  let db: AppDatabase;
  let secretRepo: DexieSecretRecordRepository;
  let idCounter: number;

  const idGen = (): UUIDv7 => makeId(++idCounter);
  const tsGen = (): IsoDateString => ts;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    secretRepo = new DexieSecretRecordRepository(db.secretRecords);
    idCounter = 100;
    _resetKeyForTesting();
  });

  afterEach(async () => {
    _resetKeyForTesting();
    db.close();
    await db.delete();
  });

  describe('isVaultInitialized', () => {
    it('returns false on fresh database', async () => {
      expect(await isVaultInitialized(secretRepo)).toBe(false);
    });

    it('returns true after setupVault', async () => {
      await setupVault('my-passphrase', secretRepo, idGen, tsGen);
      expect(await isVaultInitialized(secretRepo)).toBe(true);
    });
  });

  describe('setupVault', () => {
    it('initializes vault and leaves it unlocked', async () => {
      await setupVault('my-passphrase', secretRepo, idGen, tsGen);
      expect(isVaultUnlocked()).toBe(true);
    });

    it('stores salt and verification records in DB', async () => {
      await setupVault('my-passphrase', secretRepo, idGen, tsGen);
      const salt = await secretRepo.getByName('__vault_salt__');
      const verification = await secretRepo.getByName('__vault_verification__');
      expect(salt).toBeDefined();
      expect(verification).toBeDefined();
      expect(salt!.encryptedValue.byteLength).toBe(16);
      expect(verification!.iv.length).toBe(12);
    });

    it('throws if vault already initialized', async () => {
      await setupVault('my-passphrase', secretRepo, idGen, tsGen);
      await expect(
        setupVault('another-passphrase', secretRepo, idGen, tsGen),
      ).rejects.toThrow();
    });
  });

  describe('unlockVault', () => {
    beforeEach(async () => {
      await setupVault('correct-pass', secretRepo, idGen, tsGen);
      lockVault();
    });

    it('returns true for correct passphrase', async () => {
      const result = await unlockVault('correct-pass', secretRepo);
      expect(result).toBe(true);
    });

    it('sets vault to unlocked state after success', async () => {
      await unlockVault('correct-pass', secretRepo);
      expect(isVaultUnlocked()).toBe(true);
    });

    it('returns false for incorrect passphrase', async () => {
      const result = await unlockVault('wrong-pass', secretRepo);
      expect(result).toBe(false);
    });

    it('leaves vault locked after failed attempt', async () => {
      await unlockVault('wrong-pass', secretRepo);
      expect(isVaultUnlocked()).toBe(false);
    });

    it('works after lock/unlock cycle', async () => {
      await unlockVault('correct-pass', secretRepo);
      expect(isVaultUnlocked()).toBe(true);
      lockVault();
      expect(isVaultUnlocked()).toBe(false);
      const result = await unlockVault('correct-pass', secretRepo);
      expect(result).toBe(true);
      expect(isVaultUnlocked()).toBe(true);
    });
  });

  describe('lockVault', () => {
    it('clears derived key', async () => {
      await setupVault('my-passphrase', secretRepo, idGen, tsGen);
      expect(isVaultUnlocked()).toBe(true);
      lockVault();
      expect(isVaultUnlocked()).toBe(false);
    });

    it('getDerivedKey throws after lock', async () => {
      await setupVault('my-passphrase', secretRepo, idGen, tsGen);
      lockVault();
      expect(() => getDerivedKey()).toThrow('Vault is locked');
    });
  });

  describe('getDerivedKey', () => {
    it('returns key when unlocked', async () => {
      await setupVault('my-passphrase', secretRepo, idGen, tsGen);
      const key = getDerivedKey();
      expect(key).toBeDefined();
      expect(key.type).toBe('secret');
    });

    it('throws when locked', () => {
      expect(() => getDerivedKey()).toThrow('Vault is locked');
    });
  });
});
