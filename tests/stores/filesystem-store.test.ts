import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createFilesystemStore } from '@/stores/filesystem-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, FilesystemHandleRecord } from '@/types';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';

let idCounter = 0;
const idGen = () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => '2025-03-01T00:00:00.000Z' as IsoDateString;

function makeHandleRepo(): FilesystemHandleRepository {
  const store = new Map<string, FilesystemHandleRecord>();
  return {
    get: vi.fn(async (id: string) => store.get(id)),
    getAll: vi.fn(async () => [...store.values()]),
    put: vi.fn(async (entity: FilesystemHandleRecord) => {
      store.set(entity.id, entity);
      return entity.id;
    }),
    bulkPut: vi.fn(async (entities: FilesystemHandleRecord[]) => {
      for (const e of entities) store.set(e.id, e);
      return entities.map(e => e.id);
    }),
    delete: vi.fn(async (id: string) => { store.delete(id); }),
    count: vi.fn(async () => store.size),
    clear: vi.fn(async () => { store.clear(); }),
    getBySkillId: vi.fn(async (skillId: UUIDv7) =>
      [...store.values()].filter(h => h.grantedToSkillIds.includes(skillId)),
    ),
    grantToSkill: vi.fn(async () => {}),
    revokeFromSkill: vi.fn(async () => {}),
    deleteBySkillId: vi.fn(async () => {}),
  };
}

function makeHandle(id: UUIDv7, name: string): FilesystemHandleRecord {
  return {
    id,
    kind: 'file',
    name,
    handle: {} as FileSystemFileHandle,
    grantedToSkillIds: [],
    createdAt: tsGen(),
  };
}

let eventBus: RuntimeEventBus;

beforeEach(() => {
  idCounter = 0;
  eventBus = createRuntimeEventBus({ idGen, tsGen });
});

describe('FilesystemStore', () => {
  it('loads handles and queries permissions', async () => {
    const handleRepo = makeHandleRepo();
    const h1 = makeHandle(idGen(), 'file-a.txt');
    const h2 = makeHandle(idGen(), 'file-b.txt');
    await handleRepo.put(h1);
    await handleRepo.put(h2);

    const queryPermission = vi.fn(async () => 'granted' as PermissionState);

    const store = createFilesystemStore({ handleRepo, eventBus, queryPermission });

    await store.getState().loadHandles();

    const state = store.getState();
    expect(state.handles).toHaveLength(2);
    expect(state.handles.map(h => h.name)).toEqual(['file-a.txt', 'file-b.txt']);
    expect(state.handlePermissionStatuses[h1.id]).toBe('granted');
    expect(state.handlePermissionStatuses[h2.id]).toBe('granted');
    expect(state.loading).toBe(false);
  });

  it('revokes a handle', async () => {
    const handleRepo = makeHandleRepo();
    const h1 = makeHandle(idGen(), 'file-a.txt');
    const h2 = makeHandle(idGen(), 'file-b.txt');
    await handleRepo.put(h1);
    await handleRepo.put(h2);

    const queryPermission = vi.fn(async () => 'granted' as PermissionState);
    const store = createFilesystemStore({ handleRepo, eventBus, queryPermission });

    await store.getState().loadHandles();
    expect(store.getState().handles).toHaveLength(2);

    await store.getState().revokeHandle(h1.id);

    const state = store.getState();
    expect(state.handles).toHaveLength(1);
    expect(state.handles[0].id).toBe(h2.id);
    expect(state.handlePermissionStatuses[h1.id]).toBeUndefined();
    expect(handleRepo.delete).toHaveBeenCalledWith(h1.id);
  });

  it('returns empty when no handles', async () => {
    const handleRepo = makeHandleRepo();
    const store = createFilesystemStore({ handleRepo, eventBus });

    await store.getState().loadHandles();

    const state = store.getState();
    expect(state.handles).toEqual([]);
    expect(state.handlePermissionStatuses).toEqual({});
    expect(state.loading).toBe(false);
  });
});
