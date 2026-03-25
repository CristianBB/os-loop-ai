import { describe, it, expect, beforeEach } from 'vitest';
import { executeSyncCycle } from '@/lib/sync/sync-engine';
import type { SyncEngineDeps } from '@/lib/sync/sync-engine';
import {
  StubSyncChangeRecordRepository,
  StubSyncOperationRepository,
  StubDeviceRecordRepository,
  StubSyncRemoteAdapter,
  makeIdGen,
  makeTsGen,
  makeSyncChangeRecord,
  makeSyncRemoteRecord,
  makeDeviceRecord,
} from './sync-test-helpers';
import { StubAgentDocumentRepository, makeAgentSettings } from '../settings/settings-test-helpers';
import type { IsoDateString, SyncEntityType, SyncPreferences, UUIDv7 } from '@/types';

// ── Stub entity data resolver ──
class StubEntityDataResolver {
  private store = new Map<string, Record<string, unknown>>();

  set(entityType: SyncEntityType, entityId: UUIDv7, data: Record<string, unknown>) {
    this.store.set(`${entityType}:${entityId}`, data);
  }

  resolve = async (
    entityType: SyncEntityType,
    entityId: UUIDv7,
  ): Promise<Record<string, unknown> | undefined> => {
    return this.store.get(`${entityType}:${entityId}`);
  };

  apply = async (
    entityType: SyncEntityType,
    entityId: UUIDv7,
    data: Record<string, unknown>,
  ): Promise<void> => {
    this.store.set(`${entityType}:${entityId}`, data);
  };

  remove = async (entityType: SyncEntityType, entityId: UUIDv7): Promise<void> => {
    this.store.delete(`${entityType}:${entityId}`);
  };

  get(entityType: SyncEntityType, entityId: UUIDv7) {
    return this.store.get(`${entityType}:${entityId}`);
  }
}

function makeDeps(overrides: { syncEnabled?: boolean; adapter?: StubSyncRemoteAdapter } = {}) {
  const changeRecordRepo = new StubSyncChangeRecordRepository();
  const syncOpRepo = new StubSyncOperationRepository();
  const deviceRepo = new StubDeviceRecordRepository();
  const agentDocumentRepo = new StubAgentDocumentRepository();
  const adapter = overrides.adapter ?? new StubSyncRemoteAdapter();
  const idGen = makeIdGen();
  const tsGen = makeTsGen();
  const entityDataResolver = new StubEntityDataResolver();

  const syncPreferences: SyncPreferences = {
    enabled: overrides.syncEnabled ?? true,
    secretSyncPolicy: 'never',
    syncIntervalMs: 300_000,
    deviceName: null,
  };

  const settings = makeAgentSettings({ syncPreferences });
  agentDocumentRepo.put(settings);

  return {
    changeRecordRepo,
    syncOpRepo,
    deviceRepo,
    agentDocumentRepo,
    adapter,
    idGen,
    tsGen,
    entityDataResolver,
    settings,
  };
}

describe('sync-engine merge (pull applies records)', () => {
  it('applies pulled remote records to local storage', async () => {
    const deps = makeDeps();
    const device = makeDeviceRecord();
    await deps.deviceRepo.put(device);

    const remoteEntityId = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;
    const remoteData = { title: 'Remote Conversation', status: 'active' };

    deps.adapter.pullResponses.push({
      records: [
        makeSyncRemoteRecord({
          entityType: 'conversations',
          entityId: remoteEntityId,
          data: remoteData,
          updatedAt: '2025-03-01T14:00:00.000Z' as IsoDateString,
          syncVersion: 5,
        }),
      ],
      serverVersion: 5,
    });

    await executeSyncCycle(deps);

    // The remote record data should have been applied locally
    const applied = deps.entityDataResolver.get('conversations', remoteEntityId);
    expect(applied).toBeDefined();
    expect(applied).toEqual(remoteData);
  });

  it('uses conflict resolution when local data exists', async () => {
    const deps = makeDeps();
    const device = makeDeviceRecord();
    await deps.deviceRepo.put(device);

    const entityId = '01942e8f-8e3a-7000-8000-000000000101' as UUIDv7;

    // Local data exists with newer timestamp — local should win
    deps.entityDataResolver.set('conversations', entityId, { title: 'Local Version' });

    // Seed a local change record so the engine can build a local SyncRemoteRecord
    await deps.changeRecordRepo.put(
      makeSyncChangeRecord({
        entityType: 'conversations',
        entityId,
        changeType: 'update',
        timestamp: '2025-03-01T16:00:00.000Z' as IsoDateString, // newer than remote
        syncVersion: 3,
        synced: true,
      }),
    );

    deps.adapter.pullResponses.push({
      records: [
        makeSyncRemoteRecord({
          entityType: 'conversations',
          entityId,
          data: { title: 'Remote Version' },
          updatedAt: '2025-03-01T14:00:00.000Z' as IsoDateString, // older
          deviceId: '01942e8f-8e3a-7000-8000-000000000200' as UUIDv7,
          syncVersion: 4,
        }),
      ],
      serverVersion: 4,
    });

    await executeSyncCycle(deps);

    // Local was newer, so local version should be preserved
    const result = deps.entityDataResolver.get('conversations', entityId);
    expect(result).toEqual({ title: 'Local Version' });
  });

  it('applies remote tombstone (deletion) locally', async () => {
    const deps = makeDeps();
    const device = makeDeviceRecord();
    await deps.deviceRepo.put(device);

    const entityId = '01942e8f-8e3a-7000-8000-000000000102' as UUIDv7;

    // Local data exists
    deps.entityDataResolver.set('conversations', entityId, { title: 'Existing' });

    deps.adapter.pullResponses.push({
      records: [
        makeSyncRemoteRecord({
          entityType: 'conversations',
          entityId,
          data: {},
          updatedAt: '2025-03-01T14:00:00.000Z' as IsoDateString,
          deletedAt: '2025-03-01T14:00:00.000Z' as IsoDateString,
          syncVersion: 5,
        }),
      ],
      serverVersion: 5,
    });

    await executeSyncCycle(deps);

    // Entity should be removed
    const result = deps.entityDataResolver.get('conversations', entityId);
    expect(result).toBeUndefined();
  });
});

describe('sync-engine push (includes entity data)', () => {
  it('pushes actual entity data, not empty objects', async () => {
    const deps = makeDeps();
    const device = makeDeviceRecord();
    await deps.deviceRepo.put(device);

    deps.adapter.pullResponses.push({ records: [], serverVersion: 0 });

    const entityId = '01942e8f-8e3a-7000-8000-000000000103' as UUIDv7;
    const entityData = { title: 'My Conversation', status: 'active' };

    // Set up entity data that the resolver should find
    deps.entityDataResolver.set('conversations', entityId, entityData);

    // Add an unsynced change record
    await deps.changeRecordRepo.put(
      makeSyncChangeRecord({
        entityType: 'conversations',
        entityId,
        changeType: 'create',
        synced: false,
      }),
    );

    await executeSyncCycle(deps);

    expect(deps.adapter.pushCalls).toHaveLength(1);
    const pushedRecords = deps.adapter.pushCalls[0].records;
    expect(pushedRecords).toHaveLength(1);
    expect(pushedRecords[0].data).toEqual(entityData);
  });

  it('sends empty data for deleted entities in push', async () => {
    const deps = makeDeps();
    const device = makeDeviceRecord();
    await deps.deviceRepo.put(device);

    deps.adapter.pullResponses.push({ records: [], serverVersion: 0 });

    const entityId = '01942e8f-8e3a-7000-8000-000000000104' as UUIDv7;

    // No entity data (it was deleted), but there's a delete change record
    await deps.changeRecordRepo.put(
      makeSyncChangeRecord({
        entityType: 'conversations',
        entityId,
        changeType: 'delete',
        synced: false,
      }),
    );

    await executeSyncCycle(deps);

    expect(deps.adapter.pushCalls).toHaveLength(1);
    const pushedRecords = deps.adapter.pushCalls[0].records;
    expect(pushedRecords).toHaveLength(1);
    // Deleted entities should have empty data (entity doesn't exist anymore)
    expect(pushedRecords[0].data).toEqual({});
    expect(pushedRecords[0].deletedAt).toBeTruthy();
  });

  it('skips push records when entity data cannot be resolved and change is not delete', async () => {
    const deps = makeDeps();
    const device = makeDeviceRecord();
    await deps.deviceRepo.put(device);

    deps.adapter.pullResponses.push({ records: [], serverVersion: 0 });

    const entityId = '01942e8f-8e3a-7000-8000-000000000105' as UUIDv7;

    // No entity data available (orphan change record)
    await deps.changeRecordRepo.put(
      makeSyncChangeRecord({
        entityType: 'conversations',
        entityId,
        changeType: 'create',
        synced: false,
      }),
    );

    await executeSyncCycle(deps);

    // Should not push records without resolvable data
    if (deps.adapter.pushCalls.length > 0) {
      const pushed = deps.adapter.pushCalls[0].records;
      const match = pushed.find((r) => r.entityId === entityId);
      expect(match).toBeUndefined();
    }
  });
});
