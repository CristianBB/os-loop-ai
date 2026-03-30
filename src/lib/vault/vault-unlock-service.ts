import type { SecretRecordRepository } from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString } from '@/types';
import {
  deriveKey,
  encrypt,
  decrypt,
  generateSalt,
  VERIFICATION_PLAINTEXT,
} from './vault-encryption-service';

const VAULT_SALT_NAME = '__vault_salt__';
const VAULT_VERIFICATION_NAME = '__vault_verification__';

let _derivedKey: CryptoKey | null = null;

export async function isVaultInitialized(
  secretRepo: SecretRecordRepository,
): Promise<boolean> {
  const salt = await secretRepo.getByName(VAULT_SALT_NAME);
  return salt !== undefined;
}

export async function setupVault(
  passphrase: string,
  secretRepo: SecretRecordRepository,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<void> {
  if (await isVaultInitialized(secretRepo)) {
    throw new Error('Vault is already initialized');
  }

  const salt = generateSalt();
  const key = await deriveKey(passphrase, salt);
  const { ciphertext, iv } = await encrypt(key, VERIFICATION_PLAINTEXT);
  const now = tsGen();

  await secretRepo.put({
    id: idGen(),
    name: VAULT_SALT_NAME,
    encryptedValue: salt.buffer as ArrayBuffer,
    iv: new Uint8Array(12), // unused placeholder
    createdAt: now,
    updatedAt: now,
  });

  await secretRepo.put({
    id: idGen(),
    name: VAULT_VERIFICATION_NAME,
    encryptedValue: ciphertext,
    iv,
    createdAt: now,
    updatedAt: now,
  });

  _derivedKey = key;
}

export async function unlockVault(
  passphrase: string,
  secretRepo: SecretRecordRepository,
): Promise<boolean> {
  const saltRecord = await secretRepo.getByName(VAULT_SALT_NAME);
  const verificationRecord = await secretRepo.getByName(VAULT_VERIFICATION_NAME);

  if (!saltRecord || !verificationRecord) {
    return false;
  }

  const salt = new Uint8Array(saltRecord.encryptedValue);
  const key = await deriveKey(passphrase, salt);

  try {
    const plaintext = await decrypt(key, verificationRecord.encryptedValue, verificationRecord.iv);
    if (plaintext === VERIFICATION_PLAINTEXT) {
      _derivedKey = key;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function lockVault(): void {
  _derivedKey = null;
}

export function isVaultUnlocked(): boolean {
  return _derivedKey !== null;
}

export function getDerivedKey(): CryptoKey {
  if (_derivedKey === null) {
    throw new Error('Vault is locked');
  }
  return _derivedKey;
}

export function _resetKeyForTesting(): void {
  _derivedKey = null;
}
