import type {
  UUIDv7,
  IsoDateString,
  SyncChangeRecord,
  SyncEntityType,
  SyncChangeType,
  SyncOperation,
  SyncDirection,
  SyncStatus,
  DeviceRecord,
  SyncRemoteRecord,
  SyncPullRequest,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
  StateSnapshot,
} from '@/types';
import type {
  SyncChangeRecordRepository,
  SyncOperationRepository,
  DeviceRecordRepository,
} from '@/lib/db/repositories';
import type { SyncRemoteAdapter } from '@/lib/sync/sync-adapter';

// ── ID / timestamp generators ──

let idCounter = 9000;
export function syncId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function makeIdGen(): () => UUIDv7 {
  let c = 9000;
  return () => `01942e8f-8e3a-7000-8000-${String(++c).padStart(12, '0')}` as UUIDv7;
}

let tsCounter = 0;
export function makeTsGen(): () => IsoDateString {
  tsCounter = 0;
  return () => `2025-03-01T12:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;
}

// ── Factory functions ──

export function makeSyncChangeRecord(
  overrides?: Partial<SyncChangeRecord>,
): SyncChangeRecord {
  return {
    id: syncId(),
    entityType: 'conversations',
    entityId: syncId(),
    changeType: 'create',
    syncVersion: 1,
    timestamp: '2025-03-01T12:00:00.000Z' as IsoDateString,
    synced: false,
    ...overrides,
  };
}

export function makeSyncOperation(
  overrides?: Partial<SyncOperation>,
): SyncOperation {
  return {
    id: syncId(),
    direction: 'push' as SyncDirection,
    entityType: 'conversations',
    status: 'pending' as SyncStatus,
    recordsAffected: 0,
    startedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
    completedAt: null,
    error: null,
    ...overrides,
  };
}

export function makeDeviceRecord(
  overrides?: Partial<DeviceRecord>,
): DeviceRecord {
  return {
    id: syncId(),
    deviceName: 'Test Device',
    lastSeenAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
    lastSyncedAt: null,
    syncVersion: 0,
    ...overrides,
  };
}

export function makeSyncRemoteRecord(
  overrides?: Partial<SyncRemoteRecord>,
): SyncRemoteRecord {
  return {
    entityType: 'conversations',
    entityId: syncId(),
    data: { title: 'Test' },
    updatedAt: '2025-03-01T12:00:00.000Z' as IsoDateString,
    deviceId: syncId(),
    syncVersion: 1,
    deletedAt: null,
    ...overrides,
  };
}

// ── Stub repositories ──

export class StubSyncChangeRecordRepository implements SyncChangeRecordRepository {
  private store = new Map<string, SyncChangeRecord>();

  async get(id: string): Promise<SyncChangeRecord | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<SyncChangeRecord[]> {
    return [...this.store.values()];
  }
  async put(entity: SyncChangeRecord): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: SyncChangeRecord[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getUnsynced(): Promise<SyncChangeRecord[]> {
    return [...this.store.values()].filter((r) => !r.synced);
  }
  async getByEntityId(entityId: UUIDv7): Promise<SyncChangeRecord[]> {
    return [...this.store.values()].filter((r) => r.entityId === entityId);
  }
  async markSynced(ids: UUIDv7[]): Promise<void> {
    const idSet = new Set(ids);
    for (const [key, record] of this.store) {
      if (idSet.has(record.id)) {
        this.store.set(key, { ...record, synced: true });
      }
    }
  }
  async getSinceVersion(version: number): Promise<SyncChangeRecord[]> {
    return [...this.store.values()].filter((r) => r.syncVersion > version);
  }
}

export class StubSyncOperationRepository implements SyncOperationRepository {
  private store = new Map<string, SyncOperation>();

  async get(id: string): Promise<SyncOperation | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<SyncOperation[]> {
    return [...this.store.values()];
  }
  async put(entity: SyncOperation): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: SyncOperation[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
  async getByStatus(status: SyncStatus): Promise<SyncOperation[]> {
    return [...this.store.values()].filter((o) => o.status === status);
  }
}

export class StubDeviceRecordRepository implements DeviceRecordRepository {
  private store = new Map<string, DeviceRecord>();

  async get(id: string): Promise<DeviceRecord | undefined> {
    return this.store.get(id);
  }
  async getAll(): Promise<DeviceRecord[]> {
    return [...this.store.values()];
  }
  async put(entity: DeviceRecord): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }
  async bulkPut(entities: DeviceRecord[]): Promise<string[]> {
    return Promise.all(entities.map((e) => this.put(e)));
  }
  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }
  async count(): Promise<number> {
    return this.store.size;
  }
  async clear(): Promise<void> {
    this.store.clear();
  }
}

// ── Stub sync remote adapter ──

export class StubSyncRemoteAdapter implements SyncRemoteAdapter {
  pullResponses: SyncPullResponse[] = [];
  pushResponses: SyncPushResponse[] = [];
  registeredDevices: DeviceRecord[] = [];
  heartbeats: UUIDv7[] = [];
  removedDevices: UUIDv7[] = [];
  pullCalls: SyncPullRequest[] = [];
  pushCalls: SyncPushRequest[] = [];

  async pull(request: SyncPullRequest): Promise<SyncPullResponse> {
    this.pullCalls.push(request);
    const response = this.pullResponses.shift();
    if (!response) {
      return { records: [], serverVersion: request.lastSyncVersion };
    }
    return response;
  }

  async push(request: SyncPushRequest): Promise<SyncPushResponse> {
    this.pushCalls.push(request);
    const response = this.pushResponses.shift();
    if (!response) {
      return { accepted: request.records.length, conflicts: [], serverVersion: 1 };
    }
    return response;
  }

  async registerDevice(deviceName: string): Promise<DeviceRecord> {
    const device = makeDeviceRecord({ deviceName });
    this.registeredDevices.push(device);
    return device;
  }

  async updateDeviceHeartbeat(deviceId: UUIDv7): Promise<void> {
    this.heartbeats.push(deviceId);
  }

  async getDevices(): Promise<DeviceRecord[]> {
    return this.registeredDevices;
  }

  async removeDevice(deviceId: UUIDv7): Promise<void> {
    this.removedDevices.push(deviceId);
  }
}
