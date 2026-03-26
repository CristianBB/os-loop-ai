import type { UUIDv7, IsoDateString } from './common';

// --- Handle kinds ---

export type FileSystemHandleKind = 'file' | 'directory';

// --- Stored record (persisted in IndexedDB via structured clone) ---

export interface FilesystemHandleRecord {
  id: UUIDv7;
  kind: FileSystemHandleKind;
  name: string;
  handle: FileSystemFileHandle | FileSystemDirectoryHandle;
  grantedToSkillIds: UUIDv7[];
  createdAt: IsoDateString;
}

// --- Permission status ---

export type FilesystemPermissionStatus = 'granted' | 'denied' | 'prompt';

// --- Capability names for skill manifest declarations ---

export type FilesystemCapabilityName =
  | 'filesystem.openFile'
  | 'filesystem.openDirectory'
  | 'filesystem.read'
  | 'filesystem.write';

// --- Provider interface ---

export interface FileSystemCapabilityProvider {
  openFile(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }>;
  openDirectory(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }>;
  readFile(handleId: UUIDv7, skillId: UUIDv7): Promise<{ content: string; name: string }>;
  writeFile(handleId: UUIDv7, skillId: UUIDv7, data: string): Promise<{ bytesWritten: number; name: string }>;
  listHandles(skillId: UUIDv7): Promise<Array<{ id: UUIDv7; kind: FileSystemHandleKind; name: string }>>;
  relinkHandle(handleId: UUIDv7, skillId: UUIDv7): Promise<{ relinked: boolean; name: string }>;
}

// --- Permission manager interface ---

export interface FilesystemPermissionManager {
  queryPermission(
    handle: FileSystemFileHandle | FileSystemDirectoryHandle,
    mode: 'read' | 'readwrite',
  ): Promise<FilesystemPermissionStatus>;
  requestPermission(
    handle: FileSystemFileHandle | FileSystemDirectoryHandle,
    mode: 'read' | 'readwrite',
  ): Promise<FilesystemPermissionStatus>;
  ensurePermission(
    handle: FileSystemFileHandle | FileSystemDirectoryHandle,
    mode: 'read' | 'readwrite',
  ): Promise<void>;
}
