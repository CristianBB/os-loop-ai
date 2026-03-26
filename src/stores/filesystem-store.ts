import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { UUIDv7, FilesystemHandleRecord } from '@/types';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface FilesystemStoreDeps {
  handleRepo: FilesystemHandleRepository;
  eventBus: RuntimeEventBus;
  queryPermission?: (handle: FileSystemHandle, mode: FileSystemPermissionMode) => Promise<PermissionState>;
}

export interface FilesystemStoreState {
  handles: FilesystemHandleRecord[];
  handlePermissionStatuses: Record<string, 'granted' | 'denied' | 'prompt' | 'unknown'>;
  loading: boolean;
  error: string | null;

  loadHandles: () => Promise<void>;
  revokeHandle: (id: UUIDv7) => Promise<void>;
  revalidateHandle: (id: UUIDv7) => Promise<void>;
}

export type FilesystemStore = StoreApi<FilesystemStoreState>;

export function createFilesystemStore(deps: FilesystemStoreDeps): FilesystemStore {
  return createStore<FilesystemStoreState>((set, get) => ({
    handles: [],
    handlePermissionStatuses: {},
    loading: false,
    error: null,

    async loadHandles() {
      set({ loading: true, error: null });
      try {
        const handles = await deps.handleRepo.getAll();
        const statuses: Record<string, 'granted' | 'denied' | 'prompt' | 'unknown'> = {};
        for (const h of handles) {
          if (deps.queryPermission && h.handle) {
            try {
              const status = await deps.queryPermission(h.handle as FileSystemHandle, 'read');
              statuses[h.id] = status;
            } catch {
              statuses[h.id] = 'unknown';
            }
          } else {
            statuses[h.id] = 'unknown';
          }
        }
        set({ handles, handlePermissionStatuses: statuses, loading: false });
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : String(err) });
      }
    },

    async revokeHandle(id: UUIDv7) {
      await deps.handleRepo.delete(id);
      const handles = get().handles.filter((h) => h.id !== id);
      const statuses = { ...get().handlePermissionStatuses };
      delete statuses[id];
      set({ handles, handlePermissionStatuses: statuses });
    },

    async revalidateHandle(id: UUIDv7) {
      const handle = get().handles.find((h) => h.id === id);
      if (!handle || !deps.queryPermission || !handle.handle) return;
      try {
        const status = await deps.queryPermission(handle.handle as FileSystemHandle, 'read');
        set((s) => ({
          handlePermissionStatuses: { ...s.handlePermissionStatuses, [id]: status },
        }));
      } catch {
        set((s) => ({
          handlePermissionStatuses: { ...s.handlePermissionStatuses, [id]: 'unknown' },
        }));
      }
    },
  }));
}
