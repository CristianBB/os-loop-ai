import type { UUIDv7, IsoDateString, SyncEntityType, StateSnapshot } from '@/types';

export interface SnapshotEntitySource {
  count(): Promise<number>;
}

export interface CaptureSnapshotDeps {
  deviceId: UUIDv7;
  syncVersion: number;
  entityCounts: Record<SyncEntityType, SnapshotEntitySource>;
}

export async function captureSnapshot(deps: CaptureSnapshotDeps): Promise<StateSnapshot> {
  const entities: Record<string, number> = {};

  for (const [entityType, source] of Object.entries(deps.entityCounts)) {
    entities[entityType] = await source.count();
  }

  return {
    deviceId: deps.deviceId,
    syncVersion: deps.syncVersion,
    entities,
    timestamp: new Date().toISOString() as IsoDateString,
  };
}

export function compareSnapshots(
  local: StateSnapshot,
  remote: StateSnapshot,
): Record<string, number> {
  const allKeys = new Set([
    ...Object.keys(local.entities),
    ...Object.keys(remote.entities),
  ]);

  const deltas: Record<string, number> = {};
  for (const key of allKeys) {
    const localCount = local.entities[key] ?? 0;
    const remoteCount = remote.entities[key] ?? 0;
    deltas[key] = remoteCount - localCount;
  }

  return deltas;
}
