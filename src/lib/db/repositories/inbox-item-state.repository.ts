import type { InboxItemStateRecord } from '@/types/inbox';
import type { InboxItemStateRepository } from './interfaces';
import type { Table } from 'dexie';

export class DexieInboxItemStateRepository implements InboxItemStateRepository {
  constructor(private readonly table: Table<InboxItemStateRecord, string>) {}

  async getAll(): Promise<InboxItemStateRecord[]> {
    return this.table.toArray();
  }

  async put(record: InboxItemStateRecord): Promise<void> {
    await this.table.put(record);
  }

  async delete(id: string): Promise<void> {
    await this.table.delete(id);
  }

  async pruneExcept(activeIds: string[]): Promise<void> {
    const activeSet = new Set(activeIds);
    const all = await this.table.toArray();
    const staleIds = all.filter((r) => !activeSet.has(r.id)).map((r) => r.id);
    if (staleIds.length > 0) {
      await this.table.bulkDelete(staleIds);
    }
  }
}
