import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppDatabase, resetDatabase } from '@/lib/db/database';
import { DexieSyncChangeRecordRepository } from '@/lib/db/repositories';
import { uniqueDbName, makeId, ts, ts2 } from './db-test-helpers';
import type { SyncChangeRecord, IsoDateString } from '@/types';

describe('DexieSyncChangeRecordRepository', () => {
  let db: AppDatabase;
  let repo: DexieSyncChangeRecordRepository;

  beforeEach(async () => {
    db = new AppDatabase(uniqueDbName());
    await db.open();
    repo = new DexieSyncChangeRecordRepository(db.syncChangeRecords);
  });

  afterEach(async () => {
    db.close();
    resetDatabase();
  });

  function makeRecord(overrides?: Partial<SyncChangeRecord>): SyncChangeRecord {
    return {
      id: makeId(Math.floor(Math.random() * 99999)),
      entityType: 'conversations',
      entityId: makeId(Math.floor(Math.random() * 99999)),
      changeType: 'create',
      syncVersion: 1,
      timestamp: ts,
      synced: false,
      ...overrides,
    };
  }

  describe('getUnsynced', () => {
    it('returns only unsynced records', async () => {
      const synced = makeRecord({ id: makeId(1), synced: true, syncVersion: 1 });
      const unsynced = makeRecord({ id: makeId(2), synced: false, syncVersion: 2 });
      await repo.put(synced);
      await repo.put(unsynced);

      const result = await repo.getUnsynced();
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(unsynced.id);
    });
  });

  describe('markSynced', () => {
    it('transitions specified records to synced', async () => {
      const r1 = makeRecord({ id: makeId(10), synced: false });
      const r2 = makeRecord({ id: makeId(11), synced: false });
      await repo.put(r1);
      await repo.put(r2);

      await repo.markSynced([r1.id]);

      const stored1 = await repo.get(r1.id);
      const stored2 = await repo.get(r2.id);
      // Dexie stores booleans as 0/1 in indexed fields
      expect(stored1!.synced).toBeTruthy();
      expect(stored2!.synced).toBeFalsy();
    });
  });

  describe('getSinceVersion', () => {
    it('returns records with syncVersion greater than given', async () => {
      const r1 = makeRecord({ id: makeId(20), syncVersion: 1 });
      const r2 = makeRecord({ id: makeId(21), syncVersion: 5 });
      const r3 = makeRecord({ id: makeId(22), syncVersion: 10 });
      await repo.put(r1);
      await repo.put(r2);
      await repo.put(r3);

      const result = await repo.getSinceVersion(3);
      expect(result).toHaveLength(2);
      const versions = result.map((r) => r.syncVersion).sort((a, b) => a - b);
      expect(versions).toEqual([5, 10]);
    });
  });

  describe('getByEntityId', () => {
    it('returns records for a specific entity', async () => {
      const entityId = makeId(100);
      const r1 = makeRecord({ id: makeId(30), entityId, changeType: 'create' });
      const r2 = makeRecord({ id: makeId(31), entityId, changeType: 'update' });
      const r3 = makeRecord({ id: makeId(32), entityId: makeId(200) });
      await repo.put(r1);
      await repo.put(r2);
      await repo.put(r3);

      const result = await repo.getByEntityId(entityId);
      expect(result).toHaveLength(2);
    });
  });
});
