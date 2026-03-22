import type { IsoDateString, UUIDv7 } from './common';

export type SyncDirection = 'pull' | 'push';
export type SyncStatus = 'pending' | 'running' | 'completed' | 'failed';
export type MergeStrategy = 'last_write_wins' | 'manual';

export interface SyncOperation {
  readonly id: UUIDv7;
  direction: SyncDirection;
  entityType: string;
  status: SyncStatus;
  recordsAffected: number;
  startedAt: IsoDateString;
  completedAt: IsoDateString | null;
  error: string | null;
}

export interface DeviceRecord {
  readonly id: UUIDv7;
  deviceName: string;
  lastSeenAt: IsoDateString;
  lastSyncedAt: IsoDateString | null;
  syncVersion: number;
}

export interface StateSnapshot {
  readonly deviceId: UUIDv7;
  syncVersion: number;
  entities: Record<string, number>;
  timestamp: IsoDateString;
}

export interface EntityMergePolicy {
  entityType: string;
  strategy: MergeStrategy;
  conflictHandler: string | null;
}
