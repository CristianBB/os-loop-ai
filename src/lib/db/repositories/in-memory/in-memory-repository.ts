import type { Repository } from '../interfaces';

export class InMemoryRepository<T extends { id: string }, K extends string = string>
  implements Repository<T, K>
{
  protected readonly store = new Map<string, T>();

  async get(id: K): Promise<T | undefined> {
    return this.store.get(id);
  }

  async getAll(): Promise<T[]> {
    return [...this.store.values()];
  }

  async put(entity: T): Promise<K> {
    this.store.set(entity.id, entity);
    return entity.id as K;
  }

  async bulkPut(entities: T[]): Promise<K[]> {
    return entities.map((e) => {
      this.store.set(e.id, e);
      return e.id as K;
    });
  }

  async delete(id: K): Promise<void> {
    this.store.delete(id);
  }

  async count(): Promise<number> {
    return this.store.size;
  }

  async clear(): Promise<void> {
    this.store.clear();
  }
}
