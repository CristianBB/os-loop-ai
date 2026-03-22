import { describe, it, expect, beforeEach } from 'vitest';
import {
  recordChange,
  getUnsyncedChanges,
  markChangesSynced,
  getLocalSyncVersion,
} from '@/lib/sync/change-tracking-service';
import {
  StubSyncChangeRecordRepository,
  makeIdGen,
  makeTsGen,
} from './sync-test-helpers';
import type { SyncEntityType } from '@/types';

describe('change-tracking-service', () => {
  let repo: StubSyncChangeRecordRepository;
  let idGen: ReturnType<typeof makeIdGen>;
  let tsGen: ReturnType<typeof makeTsGen>;

  beforeEach(() => {
    repo = new StubSyncChangeRecordRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
  });

  describe('recordChange', () => {
    it('creates a SyncChangeRecord with correct fields', async () => {
      const entityId = idGen();
      const record = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'conversations',
        entityId,
        'create',
      );

      expect(record.entityType).toBe('conversations');
      expect(record.entityId).toBe(entityId);
      expect(record.changeType).toBe('create');
      expect(record.synced).toBe(false);
      expect(record.syncVersion).toBeGreaterThan(0);
    });

    it('assigns monotonically increasing syncVersion', async () => {
      const r1 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'conversations',
        idGen(),
        'create',
      );
      const r2 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'messages',
        idGen(),
        'update',
      );
      const r3 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'memories',
        idGen(),
        'delete',
      );

      expect(r2.syncVersion).toBeGreaterThan(r1.syncVersion);
      expect(r3.syncVersion).toBeGreaterThan(r2.syncVersion);
    });

    it('persists record in repository', async () => {
      const record = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'agentDocuments',
        idGen(),
        'update',
      );

      const stored = await repo.get(record.id);
      expect(stored).toBeDefined();
      expect(stored!.entityType).toBe('agentDocuments');
    });
  });

  describe('getUnsyncedChanges', () => {
    it('returns only unsynced records', async () => {
      const r1 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'conversations',
        idGen(),
        'create',
      );
      const r2 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'messages',
        idGen(),
        'create',
      );
      await repo.markSynced([r1.id]);

      const unsynced = await getUnsyncedChanges({ changeRecordRepo: repo });
      expect(unsynced).toHaveLength(1);
      expect(unsynced[0].id).toBe(r2.id);
    });
  });

  describe('markChangesSynced', () => {
    it('marks specified records as synced', async () => {
      const r1 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'conversations',
        idGen(),
        'create',
      );
      const r2 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'messages',
        idGen(),
        'create',
      );

      await markChangesSynced({ changeRecordRepo: repo }, [r1.id]);

      const stored1 = await repo.get(r1.id);
      const stored2 = await repo.get(r2.id);
      expect(stored1!.synced).toBe(true);
      expect(stored2!.synced).toBe(false);
    });
  });

  describe('getLocalSyncVersion', () => {
    it('returns 0 when no records exist', async () => {
      const version = await getLocalSyncVersion({ changeRecordRepo: repo });
      expect(version).toBe(0);
    });

    it('returns the highest syncVersion', async () => {
      await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'conversations',
        idGen(),
        'create',
      );
      await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'messages',
        idGen(),
        'update',
      );
      const r3 = await recordChange(
        { changeRecordRepo: repo, idGen, tsGen },
        'memories',
        idGen(),
        'delete',
      );

      const version = await getLocalSyncVersion({ changeRecordRepo: repo });
      expect(version).toBe(r3.syncVersion);
    });
  });
});
