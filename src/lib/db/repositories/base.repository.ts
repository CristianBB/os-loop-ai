import type { Table } from 'dexie';
import type { Repository } from './interfaces';

export class DexieRepository<T, K extends string = string> implements Repository<T, K> {
  constructor(protected readonly table: Table<T, K>) {}

  async get(id: K): Promise<T | undefined> {
    return this.table.get(id);
  }

  async getAll(): Promise<T[]> {
    return this.table.toArray();
  }

  async put(entity: T): Promise<K> {
    return this.table.put(entity) as Promise<K>;
  }

  async bulkPut(entities: T[]): Promise<K[]> {
    return this.table.bulkPut(entities, { allKeys: true }) as Promise<K[]>;
  }

  async delete(id: K): Promise<void> {
    return this.table.delete(id);
  }

  async count(): Promise<number> {
    return this.table.count();
  }

  async clear(): Promise<void> {
    return this.table.clear();
  }
}
