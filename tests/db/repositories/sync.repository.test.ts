import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieSyncOperationRepository,
  DexieDeviceRecordRepository,
} from '@/lib/db/repositories/sync.repository';
import type { SyncOperation, DeviceRecord } from '@/types';

describe('DexieSyncOperationRepository', () => {
  let db: AppDatabase;
  let repo: DexieSyncOperationRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSyncOperationRepository(db.syncOperations);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const op: SyncOperation = {
    id: makeId(1),
    direction: 'pull',
    entityType: 'conversation',
    status: 'completed',
    recordsAffected: 10,
    startedAt: ts,
    completedAt: ts,
    error: null,
  };

  it('puts and gets an operation', async () => {
    await repo.put(op);
    const result = await repo.get(op.id);
    expect(result).toBeDefined();
    expect(result!.recordsAffected).toBe(10);
  });

  it('getByStatus filters correctly', async () => {
    const failed: SyncOperation = { ...op, id: makeId(2), status: 'failed' };
    await repo.bulkPut([op, failed]);
    const results = await repo.getByStatus('completed');
    expect(results).toHaveLength(1);
  });
});

describe('DexieDeviceRecordRepository', () => {
  let db: AppDatabase;
  let repo: DexieDeviceRecordRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieDeviceRecordRepository(db.deviceRecords);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const device: DeviceRecord = {
    id: makeId(1),
    deviceName: 'MacBook',
    lastSeenAt: ts,
    lastSyncedAt: ts,
    syncVersion: 42,
  };

  it('puts and gets a device', async () => {
    await repo.put(device);
    const result = await repo.get(device.id);
    expect(result).toBeDefined();
    expect(result!.deviceName).toBe('MacBook');
    expect(result!.syncVersion).toBe(42);
  });

  it('count works', async () => {
    await repo.put(device);
    expect(await repo.count()).toBe(1);
  });
});
