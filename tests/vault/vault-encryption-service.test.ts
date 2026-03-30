import { describe, it, expect, beforeEach } from 'vitest';
import {
  deriveKey,
  encrypt,
  decrypt,
  generateSalt,
  generateIv,
  VERIFICATION_PLAINTEXT,
} from '@/lib/vault/vault-encryption-service';

describe('vault-encryption-service', () => {
  describe('deriveKey', () => {
    it('derives a CryptoKey from passphrase and salt', async () => {
      const salt = generateSalt();
      const key = await deriveKey('my-passphrase', salt);
      expect(key).toBeDefined();
      expect(key.type).toBe('secret');
      expect(key.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });
      expect(key.usages).toContain('encrypt');
      expect(key.usages).toContain('decrypt');
    });

    it('same passphrase and salt produces equivalent key (round-trip)', async () => {
      const salt = generateSalt();
      const key1 = await deriveKey('same-pass', salt);
      const key2 = await deriveKey('same-pass', salt);
      const { ciphertext, iv } = await encrypt(key1, 'test data');
      const result = await decrypt(key2, ciphertext, iv);
      expect(result).toBe('test data');
    });

    it('different passphrase produces incompatible key', async () => {
      const salt = generateSalt();
      const key1 = await deriveKey('pass-a', salt);
      const key2 = await deriveKey('pass-b', salt);
      const { ciphertext, iv } = await encrypt(key1, 'secret');
      await expect(decrypt(key2, ciphertext, iv)).rejects.toThrow();
    });

    it('different salt produces incompatible key', async () => {
      const salt1 = generateSalt();
      const salt2 = generateSalt();
      const key1 = await deriveKey('same-pass', salt1);
      const key2 = await deriveKey('same-pass', salt2);
      const { ciphertext, iv } = await encrypt(key1, 'secret');
      await expect(decrypt(key2, ciphertext, iv)).rejects.toThrow();
    });
  });

  describe('encrypt / decrypt round-trip', () => {
    let key: CryptoKey;

    beforeEach(async () => {
      const salt = generateSalt();
      key = await deriveKey('test-pass', salt);
    });

    it('encrypts and decrypts a simple string', async () => {
      const { ciphertext, iv } = await encrypt(key, 'hello world');
      const result = await decrypt(key, ciphertext, iv);
      expect(result).toBe('hello world');
    });

    it('encrypts and decrypts an empty string', async () => {
      const { ciphertext, iv } = await encrypt(key, '');
      const result = await decrypt(key, ciphertext, iv);
      expect(result).toBe('');
    });

    it('encrypts and decrypts unicode text', async () => {
      const text = 'こんにちは世界 🔐 clé secrète';
      const { ciphertext, iv } = await encrypt(key, text);
      const result = await decrypt(key, ciphertext, iv);
      expect(result).toBe(text);
    });

    it('produces different ciphertext each time due to random IV', async () => {
      const r1 = await encrypt(key, 'same input');
      const r2 = await encrypt(key, 'same input');
      const bytes1 = new Uint8Array(r1.ciphertext);
      const bytes2 = new Uint8Array(r2.ciphertext);
      // IVs must differ
      expect(r1.iv).not.toEqual(r2.iv);
      // Ciphertext must differ (overwhelmingly likely with different IVs)
      expect(bytes1).not.toEqual(bytes2);
    });

    it('decrypt fails with wrong key', async () => {
      const { ciphertext, iv } = await encrypt(key, 'secret data');
      const wrongKey = await deriveKey('wrong-pass', generateSalt());
      await expect(decrypt(wrongKey, ciphertext, iv)).rejects.toThrow();
    });

    it('decrypt fails with wrong IV', async () => {
      const { ciphertext } = await encrypt(key, 'secret data');
      const wrongIv = generateIv();
      await expect(decrypt(key, ciphertext, wrongIv)).rejects.toThrow();
    });

    it('decrypt fails with tampered ciphertext', async () => {
      const { ciphertext, iv } = await encrypt(key, 'secret data');
      const tampered = new Uint8Array(ciphertext);
      tampered[0] ^= 0xff;
      await expect(decrypt(key, tampered.buffer, iv)).rejects.toThrow();
    });
  });

  describe('generateSalt', () => {
    it('returns 16 bytes', () => {
      const salt = generateSalt();
      expect(salt).toBeInstanceOf(Uint8Array);
      expect(salt.length).toBe(16);
    });

    it('returns different values on successive calls', () => {
      const a = generateSalt();
      const b = generateSalt();
      expect(a).not.toEqual(b);
    });
  });

  describe('generateIv', () => {
    it('returns 12 bytes', () => {
      const iv = generateIv();
      expect(iv).toBeInstanceOf(Uint8Array);
      expect(iv.length).toBe(12);
    });

    it('returns different values on successive calls', () => {
      const a = generateIv();
      const b = generateIv();
      expect(a).not.toEqual(b);
    });
  });

  describe('VERIFICATION_PLAINTEXT', () => {
    it('is a non-empty string constant', () => {
      expect(typeof VERIFICATION_PLAINTEXT).toBe('string');
      expect(VERIFICATION_PLAINTEXT.length).toBeGreaterThan(0);
    });
  });
});
