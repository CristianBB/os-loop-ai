import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId, isArrayBuffer, isUint8Array } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieSecretRecordRepository,
  DexieCredentialBindingRepository,
} from '@/lib/db/repositories/vault.repository';
import type { SecretRecord, CredentialBinding } from '@/types';

describe('DexieSecretRecordRepository', () => {
  let db: AppDatabase;
  let repo: DexieSecretRecordRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSecretRecordRepository(db.secretRecords);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const secret: SecretRecord = {
    id: makeId(1),
    name: 'OpenAI API Key',
    encryptedValue: new Uint8Array([1, 2, 3, 4]).buffer,
    iv: new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]),
    createdAt: ts,
    updatedAt: ts,
  };

  it('persists and retrieves a secret with ArrayBuffer and Uint8Array', async () => {
    await repo.put(secret);
    const result = await repo.get(secret.id);
    expect(result).toBeDefined();
    expect(isArrayBuffer(result!.encryptedValue)).toBe(true);
    expect(new Uint8Array(result!.encryptedValue)).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(isUint8Array(result!.iv)).toBe(true);
    expect(result!.iv[0]).toBe(10);
    expect(result!.iv.length).toBe(12);
  });

  it('getByName returns matching secret', async () => {
    await repo.put(secret);
    const result = await repo.getByName('OpenAI API Key');
    expect(result).toBeDefined();
    expect(result!.id).toBe(secret.id);
  });

  it('getByName returns undefined for non-existent', async () => {
    const result = await repo.getByName('non-existent');
    expect(result).toBeUndefined();
  });
});

describe('DexieCredentialBindingRepository', () => {
  let db: AppDatabase;
  let repo: DexieCredentialBindingRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieCredentialBindingRepository(db.credentialBindings);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const binding: CredentialBinding = {
    id: makeId(1),
    secretId: makeId(10),
    targetType: 'skill',
    targetId: 'search',
    scope: 'api_key',
    allowedDomains: ['https://api.search.com/*'],
    allowedTools: [],
    createdAt: ts,
    revokedAt: null,
  };

  it('puts and gets a binding', async () => {
    await repo.put(binding);
    const result = await repo.get(binding.id);
    expect(result).toBeDefined();
    expect(result!.scope).toBe('api_key');
  });

  it('getBySecretId returns bindings for a secret', async () => {
    const other: CredentialBinding = { ...binding, id: makeId(2), secretId: makeId(99) };
    await repo.bulkPut([binding, other]);
    const results = await repo.getBySecretId(makeId(10));
    expect(results).toHaveLength(1);
  });

  it('getByTarget returns bindings for a target', async () => {
    await repo.put(binding);
    const results = await repo.getByTarget('skill', 'search');
    expect(results).toHaveLength(1);
  });

  it('getActive returns only non-revoked bindings', async () => {
    const revoked: CredentialBinding = { ...binding, id: makeId(2), revokedAt: ts };
    await repo.bulkPut([binding, revoked]);
    const active = await repo.getActive();
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe(binding.id);
  });
});
