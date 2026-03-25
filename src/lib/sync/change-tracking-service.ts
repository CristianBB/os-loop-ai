import type {
  UUIDv7,
  IsoDateString,
  SyncChangeRecord,
  SyncEntityType,
  SyncChangeType,
} from '@/types';
import type { SyncChangeRecordRepository } from '@/lib/db/repositories';

export interface ChangeTrackingDeps {
  changeRecordRepo: SyncChangeRecordRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

let versionCounter = 0;

function nextSyncVersion(): number {
  return ++versionCounter;
}

export function resetVersionCounter(): void {
  versionCounter = 0;
}

export async function recordChange(
  deps: ChangeTrackingDeps,
  entityType: SyncEntityType,
  entityId: UUIDv7,
  changeType: SyncChangeType,
): Promise<SyncChangeRecord> {
  const record: SyncChangeRecord = {
    id: deps.idGen(),
    entityType,
    entityId,
    changeType,
    syncVersion: nextSyncVersion(),
    timestamp: deps.tsGen(),
    synced: false,
  };
  await deps.changeRecordRepo.put(record);
  return record;
}

export async function getUnsyncedChanges(deps: {
  changeRecordRepo: SyncChangeRecordRepository;
}): Promise<SyncChangeRecord[]> {
  return deps.changeRecordRepo.getUnsynced();
}

export async function markChangesSynced(
  deps: { changeRecordRepo: SyncChangeRecordRepository },
  ids: UUIDv7[],
): Promise<void> {
  await deps.changeRecordRepo.markSynced(ids);
}

export async function getLocalSyncVersion(deps: {
  changeRecordRepo: SyncChangeRecordRepository;
}): Promise<number> {
  const all = await deps.changeRecordRepo.getAll();
  if (all.length === 0) return 0;
  return Math.max(...all.map((r) => r.syncVersion));
}
