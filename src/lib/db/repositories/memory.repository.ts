import type { UUIDv7, IsoDateString, MemoryEntry, MemoryCategory } from '@/types';
import { DexieRepository } from './base.repository';
import type { MemoryEntryRepository } from './interfaces';

export class DexieMemoryEntryRepository
  extends DexieRepository<MemoryEntry>
  implements MemoryEntryRepository
{
  async getByCategory(category: MemoryCategory): Promise<MemoryEntry[]> {
    return this.table.where('category').equals(category).toArray();
  }

  async getByTags(tag: string): Promise<MemoryEntry[]> {
    return this.table.where('tags').equals(tag).toArray();
  }

  async getBySourceSession(sessionId: UUIDv7): Promise<MemoryEntry[]> {
    return this.table.where('sourceSessionId').equals(sessionId).toArray();
  }

  async getAllEmbeddings(): Promise<Array<{ id: UUIDv7; embedding: Float32Array }>> {
    const entries = await this.table.toArray();
    return entries.map((e) => ({ id: e.id, embedding: e.embedding }));
  }

  async recordAccess(id: UUIDv7, now: IsoDateString): Promise<void> {
    await this.table
      .where(':id')
      .equals(id)
      .modify((entry) => {
        entry.accessCount = (entry.accessCount ?? 0) + 1;
        entry.lastAccessedAt = now;
      });
  }
}
