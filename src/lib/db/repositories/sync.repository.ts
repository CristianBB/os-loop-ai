import type { SyncOperation, SyncStatus, DeviceRecord } from '@/types';
import { DexieRepository } from './base.repository';
import type { SyncOperationRepository, DeviceRecordRepository } from './interfaces';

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
