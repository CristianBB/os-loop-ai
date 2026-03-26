import type {
  UUIDv7,
  IsoDateString,
  FileSystemCapabilityProvider,
  FilesystemPermissionManager,
  FileSystemHandleKind,
} from '@/types';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { FilesystemHandleMissingError, FilesystemAccessDeniedError } from './errors';

export interface FileSystemCapabilityProviderDeps {
  handleRepo: FilesystemHandleRepository;
  permissionManager: FilesystemPermissionManager;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  runId: UUIDv7;
  showOpenFilePicker: () => Promise<FileSystemFileHandle[]>;
  showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
}

function assertSkillAccess(grantedToSkillIds: UUIDv7[], skillId: UUIDv7, handleId: UUIDv7): void {
  if (!grantedToSkillIds.includes(skillId)) {
    throw new FilesystemAccessDeniedError(handleId, skillId);
  }
}

export function createFileSystemCapabilityProvider(
  deps: FileSystemCapabilityProviderDeps,
): FileSystemCapabilityProvider {
  async function openFile(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    const [fileHandle] = await deps.showOpenFilePicker();
    const id = deps.idGen();
    await deps.handleRepo.put({
      id,
      kind: 'file',
      name: fileHandle.name,
      handle: fileHandle,
      grantedToSkillIds: [skillId],
      createdAt: deps.tsGen(),
    });
    return { handleId: id, name: fileHandle.name };
  }

  async function openDirectory(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    const dirHandle = await deps.showDirectoryPicker();
    const id = deps.idGen();
    await deps.handleRepo.put({
      id,
      kind: 'directory',
      name: dirHandle.name,
      handle: dirHandle,
      grantedToSkillIds: [skillId],
      createdAt: deps.tsGen(),
    });
    return { handleId: id, name: dirHandle.name };
  }

  async function readFile(
    handleId: UUIDv7,
    skillId: UUIDv7,
  ): Promise<{ content: string; name: string }> {
    const record = await deps.handleRepo.get(handleId);
    if (!record) {
      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId: deps.runId,
        timestamp: deps.tsGen(),
        type: 'filesystem.handle_missing',
        payload: { handleId, skillId, operation: 'read' },
      });
      throw new FilesystemHandleMissingError(handleId, 'read');
    }

    assertSkillAccess(record.grantedToSkillIds, skillId, handleId);
    await deps.permissionManager.ensurePermission(record.handle as FileSystemFileHandle, 'read');

    const file = await (record.handle as FileSystemFileHandle).getFile();
    const content = await file.text();
    return { content, name: record.name };
  }

  async function writeFile(
    handleId: UUIDv7,
    skillId: UUIDv7,
    data: string,
  ): Promise<{ bytesWritten: number; name: string }> {
    const record = await deps.handleRepo.get(handleId);
    if (!record) {
      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId: deps.runId,
        timestamp: deps.tsGen(),
        type: 'filesystem.handle_missing',
        payload: { handleId, skillId, operation: 'write' },
      });
      throw new FilesystemHandleMissingError(handleId, 'write');
    }

    assertSkillAccess(record.grantedToSkillIds, skillId, handleId);
    await deps.permissionManager.ensurePermission(record.handle as FileSystemFileHandle, 'readwrite');

    const writable = await (record.handle as FileSystemFileHandle).createWritable();
    await writable.write(data);
    await writable.close();

    const encoder = new TextEncoder();
    const bytesWritten = encoder.encode(data).byteLength;
    return { bytesWritten, name: record.name };
  }

  async function listHandles(
    skillId: UUIDv7,
  ): Promise<Array<{ id: UUIDv7; kind: FileSystemHandleKind; name: string }>> {
    const records = await deps.handleRepo.getBySkillId(skillId);
    return records.map((r) => ({ id: r.id, kind: r.kind, name: r.name }));
  }

  return { openFile, openDirectory, readFile, writeFile, listHandles };
}
