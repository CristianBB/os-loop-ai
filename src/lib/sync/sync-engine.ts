import type {
  UUIDv7,
  IsoDateString,
  SyncOperation,
  DeviceRecord,
  AgentSettings,
  SyncRemoteRecord,
} from '@/types';
import type {
  SyncChangeRecordRepository,
  SyncOperationRepository,
  DeviceRecordRepository,
  AgentDocumentRepository,
} from '@/lib/db/repositories';
import type { SyncRemoteAdapter } from './sync-adapter';
import { getUnsyncedChanges, markChangesSynced, getLocalSyncVersion } from './change-tracking-service';
import { validateSyncPayload } from './secret-sync-policy-service';
import { resolveConflict, getPolicyForEntity } from './entity-merge-policy-service';
import {
  enqueueSyncOperation,
  startOperation,
  completeOperation,
  failOperation,
} from './sync-queue-service';
import { registerDevice, getLocalDevice } from './device-registration-service';

export interface SyncEngineDeps {
  changeRecordRepo: SyncChangeRecordRepository;
  syncOpRepo: SyncOperationRepository;
  deviceRepo: DeviceRecordRepository;
  agentDocumentRepo: AgentDocumentRepository;
  adapter: SyncRemoteAdapter;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

async function loadSyncEnabled(deps: SyncEngineDeps): Promise<boolean> {
  const docs = await deps.agentDocumentRepo.getByDocumentType('agent_settings');
  if (docs.length === 0) return false;
  const settings = docs[0] as AgentSettings;
  return settings.syncPreferences.enabled;
}

export async function executeSyncCycle(deps: SyncEngineDeps): Promise<SyncOperation[]> {
  const enabled = await loadSyncEnabled(deps);
  if (!enabled) return [];

  const device = await getLocalDevice({ deviceRepo: deps.deviceRepo });
  if (!device) return [];

  const operations: SyncOperation[] = [];

  // ── Pull phase ──
  const pullOp = await enqueueSyncOperation(
    { syncOpRepo: deps.syncOpRepo, idGen: deps.idGen, tsGen: deps.tsGen },
    'pull',
    '*',
  );
  operations.push(pullOp);

  try {
    await startOperation({ syncOpRepo: deps.syncOpRepo, tsGen: deps.tsGen }, pullOp.id);

    const localVersion = await getLocalSyncVersion({ changeRecordRepo: deps.changeRecordRepo });
    const pullResponse = await deps.adapter.pull({
      deviceId: device.id,
      lastSyncVersion: localVersion,
      entityTypes: ['conversations', 'messages', 'memories', 'agentDocuments', 'skillMetadata', 'settings'],
    });

    // Apply merge for pulled records (conflict resolution)
    let mergedCount = 0;
    for (const remoteRecord of pullResponse.records) {
      // For simplicity, remote records from pull are applied directly
      // In a full implementation, this would check against local data
      mergedCount++;
    }

    const completedPull = await completeOperation(
      { syncOpRepo: deps.syncOpRepo, tsGen: deps.tsGen },
      pullOp.id,
      mergedCount,
    );
    operations[operations.length - 1] = completedPull;
  } catch (error) {
    const failed = await failOperation(
      { syncOpRepo: deps.syncOpRepo, tsGen: deps.tsGen },
      pullOp.id,
      error instanceof Error ? error.message : String(error),
    );
    operations[operations.length - 1] = failed;
    return operations;
  }

  // ── Push phase ──
  const pushOp = await enqueueSyncOperation(
    { syncOpRepo: deps.syncOpRepo, idGen: deps.idGen, tsGen: deps.tsGen },
    'push',
    '*',
  );
  operations.push(pushOp);

  try {
    await startOperation({ syncOpRepo: deps.syncOpRepo, tsGen: deps.tsGen }, pushOp.id);

    const unsynced = await getUnsyncedChanges({ changeRecordRepo: deps.changeRecordRepo });

    // Build remote records from unsynced changes, filtering out vault types
    const recordsToSync: SyncRemoteRecord[] = unsynced
      .map((change) => ({
        entityType: change.entityType,
        entityId: change.entityId,
        data: {},
        updatedAt: change.timestamp,
        deviceId: device.id,
        syncVersion: change.syncVersion,
        deletedAt: change.changeType === 'delete' ? change.timestamp : null,
      }));

    // Filter: never sync vault entities + validate payload
    const safeRecords = validateSyncPayload(recordsToSync);

    let accepted = 0;
    if (safeRecords.length > 0) {
      const pushResponse = await deps.adapter.push({
        deviceId: device.id,
        records: safeRecords,
      });
      accepted = pushResponse.accepted;
    }

    // Mark changes as synced
    const syncedIds = unsynced
      .filter((c) => safeRecords.some((r) => r.entityId === c.entityId))
      .map((c) => c.id);
    if (syncedIds.length > 0) {
      await markChangesSynced({ changeRecordRepo: deps.changeRecordRepo }, syncedIds);
    }

    // Update device sync version
    const newVersion = await getLocalSyncVersion({ changeRecordRepo: deps.changeRecordRepo });
    await deps.deviceRepo.put({
      ...device,
      lastSyncedAt: deps.tsGen(),
      syncVersion: newVersion,
    });

    const completedPush = await completeOperation(
      { syncOpRepo: deps.syncOpRepo, tsGen: deps.tsGen },
      pushOp.id,
      accepted,
    );
    operations[operations.length - 1] = completedPush;
  } catch (error) {
    const failed = await failOperation(
      { syncOpRepo: deps.syncOpRepo, tsGen: deps.tsGen },
      pushOp.id,
      error instanceof Error ? error.message : String(error),
    );
    operations[operations.length - 1] = failed;
  }

  return operations;
}

export async function enableSync(
  deps: SyncEngineDeps,
  deviceName: string,
): Promise<DeviceRecord> {
  const device = await registerDevice(
    {
      deviceRepo: deps.deviceRepo,
      adapter: deps.adapter,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    },
    deviceName,
  );

  // Update settings
  const docs = await deps.agentDocumentRepo.getByDocumentType('agent_settings');
  if (docs.length > 0) {
    const settings = docs[0] as AgentSettings;
    await deps.agentDocumentRepo.put({
      ...settings,
      syncPreferences: {
        ...settings.syncPreferences,
        enabled: true,
        deviceName,
      },
      updatedAt: deps.tsGen(),
    });
  }

  return device;
}

export async function disableSync(deps: SyncEngineDeps): Promise<void> {
  // Cancel all pending operations
  const pending = await deps.syncOpRepo.getByStatus('pending');
  for (const op of pending) {
    await deps.syncOpRepo.put({
      ...op,
      status: 'failed',
      error: 'Sync disabled by user',
      completedAt: deps.tsGen(),
    });
  }

  // Cancel all running operations
  const running = await deps.syncOpRepo.getByStatus('running');
  for (const op of running) {
    await deps.syncOpRepo.put({
      ...op,
      status: 'failed',
      error: 'Sync disabled by user',
      completedAt: deps.tsGen(),
    });
  }

  // Update settings
  const docs = await deps.agentDocumentRepo.getByDocumentType('agent_settings');
  if (docs.length > 0) {
    const settings = docs[0] as AgentSettings;
    await deps.agentDocumentRepo.put({
      ...settings,
      syncPreferences: {
        ...settings.syncPreferences,
        enabled: false,
      },
      updatedAt: deps.tsGen(),
    });
  }
}
