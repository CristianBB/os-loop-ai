import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId, isArrayBuffer, isUint8Array } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieOAuthTokenRepository } from '@/lib/db/repositories/oauth-token.repository';
import type { OAuthTokenRecord, UUIDv7 } from '@/types';

function makeTokenRecord(skillId: UUIDv7, providerId: string): OAuthTokenRecord {
  const payload = JSON.stringify({ accessToken: 'at-123', refreshToken: 'rt-456', expiresAt: '2099-12-31T23:59:59.000Z' });
  return {
    id: `${skillId}:${providerId}`,
    skillId,
    providerId,
    encryptedPayload: new TextEncoder().encode(payload).buffer as ArrayBuffer,
    iv: new Uint8Array(12),
    createdAt: ts,
    updatedAt: ts,
  };
}

describe('DexieOAuthTokenRepository', () => {
  let db: AppDatabase;
  let repo: DexieOAuthTokenRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieOAuthTokenRepository(db.oauthTokens);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets a token record', async () => {
    const record = makeTokenRecord(makeId(1), 'github');
    await repo.put(record);

    const retrieved = await repo.get(record.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.skillId).toBe(makeId(1));
    expect(retrieved!.providerId).toBe('github');
    expect(isArrayBuffer(retrieved!.encryptedPayload)).toBe(true);
    expect(isUint8Array(retrieved!.iv)).toBe(true);
  });

  it('getBySkillAndProvider returns matching record', async () => {
    const record = makeTokenRecord(makeId(1), 'google');
    await repo.put(record);

    const found = await repo.getBySkillAndProvider(makeId(1), 'google');
    expect(found).toBeDefined();
    expect(found!.id).toBe(record.id);
  });

  it('getBySkillAndProvider returns undefined for non-existent', async () => {
    const found = await repo.getBySkillAndProvider(makeId(99), 'slack');
    expect(found).toBeUndefined();
  });

  it('getBySkillId returns all tokens for a skill', async () => {
    await repo.put(makeTokenRecord(makeId(1), 'github'));
    await repo.put(makeTokenRecord(makeId(1), 'google'));
    await repo.put(makeTokenRecord(makeId(2), 'github'));

    const results = await repo.getBySkillId(makeId(1));
    expect(results).toHaveLength(2);
    expect(results.map((r) => r.providerId).sort()).toEqual(['github', 'google']);
  });

  it('deleteBySkillId removes all tokens for a skill', async () => {
    await repo.put(makeTokenRecord(makeId(1), 'github'));
    await repo.put(makeTokenRecord(makeId(1), 'google'));
    await repo.put(makeTokenRecord(makeId(2), 'github'));

    await repo.deleteBySkillId(makeId(1));

    const remaining = await repo.getAll();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].skillId).toBe(makeId(2));
  });

  it('overwrites existing record with same composite key', async () => {
    const record1 = makeTokenRecord(makeId(1), 'github');
    await repo.put(record1);

    const record2: OAuthTokenRecord = {
      ...record1,
      updatedAt: ts2,
    };
    await repo.put(record2);

    const all = await repo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].updatedAt).toBe(ts2);
  });

  it('count returns correct number of records', async () => {
    await repo.put(makeTokenRecord(makeId(1), 'github'));
    await repo.put(makeTokenRecord(makeId(2), 'google'));
    expect(await repo.count()).toBe(2);
  });
});
