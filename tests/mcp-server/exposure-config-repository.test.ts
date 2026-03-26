import { describe, it, expect } from 'vitest';
import type { UUIDv7, IsoDateString } from '@/types';
import type {
  McpServerExposureConfig,
  McpServerExposureConfigRepository,
} from '@/lib/db/repositories/interfaces';

class InMemoryMcpServerExposureConfigRepository implements McpServerExposureConfigRepository {
  private store = new Map<string, McpServerExposureConfig>();

  async get(id: string): Promise<McpServerExposureConfig | undefined> {
    return this.store.get(id);
  }

  async getAll(): Promise<McpServerExposureConfig[]> {
    return [...this.store.values()];
  }

  async put(entity: McpServerExposureConfig): Promise<string> {
    this.store.set(entity.id, entity);
    return entity.id;
  }

  async bulkPut(entities: McpServerExposureConfig[]): Promise<string[]> {
    return entities.map((e) => {
      this.store.set(e.id, e);
      return e.id;
    });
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

  async getActive(): Promise<McpServerExposureConfig | undefined> {
    const all = [...this.store.values()];
    if (all.length === 0) return undefined;
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }
}

function makeConfig(overrides?: Partial<McpServerExposureConfig>): McpServerExposureConfig {
  return {
    id: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    allowedToolNames: ['search-memory', 'run-skill'],
    allowedResourceUris: ['osloop://recent-memories'],
    updatedAt: '2025-03-01T00:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('McpServerExposureConfigRepository', () => {
  it('stores and retrieves a config', async () => {
    const repo = new InMemoryMcpServerExposureConfigRepository();
    const config = makeConfig();

    await repo.put(config);
    const retrieved = await repo.get(config.id);

    expect(retrieved).toEqual(config);
  });

  it('getActive returns the most recently updated config', async () => {
    const repo = new InMemoryMcpServerExposureConfigRepository();

    const older = makeConfig({
      id: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
      updatedAt: '2025-01-01T00:00:00.000Z' as IsoDateString,
    });
    const newer = makeConfig({
      id: '01942e8f-0000-7000-8000-000000000002' as UUIDv7,
      updatedAt: '2025-03-01T00:00:00.000Z' as IsoDateString,
      allowedToolNames: ['get-run-status'],
    });

    await repo.put(older);
    await repo.put(newer);

    const active = await repo.getActive();
    expect(active).toEqual(newer);
    expect(active!.allowedToolNames).toEqual(['get-run-status']);
  });

  it('getActive returns undefined when empty', async () => {
    const repo = new InMemoryMcpServerExposureConfigRepository();
    const active = await repo.getActive();
    expect(active).toBeUndefined();
  });

  it('deletes a config', async () => {
    const repo = new InMemoryMcpServerExposureConfigRepository();
    const config = makeConfig();

    await repo.put(config);
    await repo.delete(config.id);

    const retrieved = await repo.get(config.id);
    expect(retrieved).toBeUndefined();
  });

  it('updates a config in place', async () => {
    const repo = new InMemoryMcpServerExposureConfigRepository();
    const config = makeConfig();
    await repo.put(config);

    const updated = {
      ...config,
      allowedToolNames: ['search-memory', 'run-skill', 'get-run-status'],
      updatedAt: '2025-03-02T00:00:00.000Z' as IsoDateString,
    };
    await repo.put(updated);

    const retrieved = await repo.get(config.id);
    expect(retrieved!.allowedToolNames).toEqual(['search-memory', 'run-skill', 'get-run-status']);
  });

  it('counts configs correctly', async () => {
    const repo = new InMemoryMcpServerExposureConfigRepository();
    expect(await repo.count()).toBe(0);

    await repo.put(makeConfig());
    expect(await repo.count()).toBe(1);

    await repo.put(makeConfig({ id: '01942e8f-0000-7000-8000-000000000002' as UUIDv7 }));
    expect(await repo.count()).toBe(2);
  });
});
