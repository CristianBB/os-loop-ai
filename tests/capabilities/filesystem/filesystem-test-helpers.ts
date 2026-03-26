import type { UUIDv7, IsoDateString, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

let idCounter = 0;

export function createTestIdGen(): () => UUIDv7 {
  return () => `test-id-${++idCounter}` as UUIDv7;
}

export function createTestTsGen(): () => IsoDateString {
  return () => new Date().toISOString() as IsoDateString;
}

export function createMockEventBus(): RuntimeEventBus & { emitted: Array<{ type: string; payload: unknown }> } {
  const subscribers = new Map<string, Set<(event: unknown) => void>>();
  const allSubscribers = new Set<(event: unknown) => void>();
  const emitted: Array<{ type: string; payload: unknown }> = [];

  return {
    emitted,
    subscribe<T extends RuntimeEventType>(type: T, callback: (event: RuntimeEventOf<T>) => void): () => void {
      if (!subscribers.has(type)) subscribers.set(type, new Set());
      const set = subscribers.get(type)!;
      set.add(callback as (event: unknown) => void);
      return () => { set.delete(callback as (event: unknown) => void); };
    },
    subscribeAll(callback: (event: unknown) => void): () => void {
      allSubscribers.add(callback);
      return () => { allSubscribers.delete(callback); };
    },
    emit<T extends RuntimeEventType>(event: RuntimeEventOf<T>): void {
      emitted.push({ type: event.type, payload: event.payload });
      const set = subscribers.get(event.type);
      if (set) set.forEach((cb) => cb(event));
      allSubscribers.forEach((cb) => cb(event));
    },
  } as RuntimeEventBus & { emitted: Array<{ type: string; payload: unknown }> };
}

export interface MockFileSystemFileHandle extends FileSystemFileHandle {
  _mockContent: string;
  _mockPermission: PermissionState;
}

export function createMockFileHandle(
  name: string,
  content = 'mock content',
  permission: PermissionState = 'granted',
): MockFileSystemFileHandle {
  const writtenChunks: string[] = [];

  const handle = {
    kind: 'file' as const,
    name,
    _mockContent: content,
    _mockPermission: permission,
    isSameEntry: async () => false,
    queryPermission: async (descriptor?: FileSystemHandlePermissionDescriptor) => {
      void descriptor;
      return handle._mockPermission;
    },
    requestPermission: async (descriptor?: FileSystemHandlePermissionDescriptor) => {
      void descriptor;
      return handle._mockPermission;
    },
    getFile: async () => {
      const file = new File([handle._mockContent], name, { type: 'text/plain' });
      if (!file.text) {
        (file as unknown as Record<string, unknown>).text = async () => handle._mockContent;
      }
      return file;
    },
    createWritable: async () => ({
      write: async (data: string) => { writtenChunks.push(data); handle._mockContent = data; },
      close: async () => {},
      seek: async () => {},
      truncate: async () => {},
      locked: false,
      abort: async () => {},
      getWriter: () => { throw new Error('not implemented'); },
    }),
  } as unknown as MockFileSystemFileHandle;

  return handle;
}

export interface MockFileSystemDirectoryHandle extends FileSystemDirectoryHandle {
  _mockPermission: PermissionState;
}

export function createMockDirectoryHandle(
  name: string,
  permission: PermissionState = 'granted',
): MockFileSystemDirectoryHandle {
  const handle = {
    kind: 'directory' as const,
    name,
    _mockPermission: permission,
    isSameEntry: async () => false,
    queryPermission: async (descriptor?: FileSystemHandlePermissionDescriptor) => {
      void descriptor;
      return handle._mockPermission;
    },
    requestPermission: async (descriptor?: FileSystemHandlePermissionDescriptor) => {
      void descriptor;
      return handle._mockPermission;
    },
  } as unknown as MockFileSystemDirectoryHandle;

  return handle;
}

export function createMockOpenFilePicker(handle: FileSystemFileHandle): () => Promise<FileSystemFileHandle[]> {
  return async () => [handle];
}

export function createMockOpenDirectoryPicker(handle: FileSystemDirectoryHandle): () => Promise<FileSystemDirectoryHandle> {
  return async () => handle;
}

export function resetIdCounter(): void {
  idCounter = 0;
}
