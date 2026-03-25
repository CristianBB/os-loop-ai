import type { SyncOperation, SyncStatus, SyncChangeRecord, DeviceRecord, UUIDv7 } from '@/types';
import { DexieRepository } from './base.repository';
import type {
  SyncOperationRepository,
  DeviceRecordRepository,
  SyncChangeRecordRepository,
} from './interfaces';

export class DexieSyncOperationRepository
  extends DexieRepository<SyncOperation>
  implements SyncOperationRepository
{
  async getByStatus(status: SyncStatus): Promise<SyncOperation[]> {
    return this.table.where('status').equals(status).toArray();
  }
}

export class DexieDeviceRecordRepository
  extends DexieRepository<DeviceRecord>
  implements DeviceRecordRepository {}

export class DexieSyncChangeRecordRepository
  extends DexieRepository<SyncChangeRecord>
  implements SyncChangeRecordRepository
{
  async getUnsynced(): Promise<SyncChangeRecord[]> {
    return this.table.filter((r) => !r.synced).toArray();
  }

  async getByEntityId(entityId: UUIDv7): Promise<SyncChangeRecord[]> {
    return this.table.where('entityId').equals(entityId).toArray();
  }

  async markSynced(ids: UUIDv7[]): Promise<void> {
    await this.table
      .where('id')
      .anyOf(ids)
      .modify({ synced: true });
  }

  async getSinceVersion(version: number): Promise<SyncChangeRecord[]> {
    return this.table.where('syncVersion').above(version).toArray();
  }
}
