import type { IsoDateString, UUIDv7 } from './common';

export type SyncDirection = 'pull' | 'push';
export type SyncStatus = 'pending' | 'running' | 'completed' | 'failed';
export type MergeStrategy = 'last_write_wins' | 'manual';

export type SyncEntityType =
  | 'conversations'
  | 'messages'
  | 'memories'
  | 'agentDocuments'
  | 'skillMetadata'
  | 'settings';

export type SecretSyncPolicy = 'never' | 'encrypted_only';

export type SyncChangeType = 'create' | 'update' | 'delete';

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

export interface SyncChangeRecord {
  readonly id: UUIDv7;
  entityType: SyncEntityType;
  entityId: UUIDv7;
  changeType: SyncChangeType;
  syncVersion: number;
  timestamp: IsoDateString;
  synced: boolean;
}

export interface SyncPreferences {
  enabled: boolean;
  secretSyncPolicy: SecretSyncPolicy;
  syncIntervalMs: number;
  deviceName: string | null;
}

export interface SyncPullRequest {
  deviceId: UUIDv7;
  lastSyncVersion: number;
  entityTypes: SyncEntityType[];
}

export interface SyncPullResponse {
  records: SyncRemoteRecord[];
  serverVersion: number;
}

export interface SyncPushRequest {
  deviceId: UUIDv7;
  records: SyncRemoteRecord[];
}

export interface SyncPushResponse {
  accepted: number;
  conflicts: SyncConflict[];
  serverVersion: number;
}

export interface SyncRemoteRecord {
  entityType: SyncEntityType;
  entityId: UUIDv7;
  data: Record<string, unknown>;
  updatedAt: IsoDateString;
  deviceId: UUIDv7;
  syncVersion: number;
  deletedAt: IsoDateString | null;
}

export interface SyncConflict {
  entityType: SyncEntityType;
  entityId: UUIDv7;
  localVersion: SyncRemoteRecord;
  remoteVersion: SyncRemoteRecord;
  resolution: 'local_wins' | 'remote_wins';
}
