import type { UUIDv7, IsoDateString, FilesystemPermissionStatus, FilesystemPermissionManager } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { FilesystemPermissionRequiredError } from './errors';

export interface PermissionManagerDeps {
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  runId: UUIDv7;
}

export function createPermissionManager(deps: PermissionManagerDeps): FilesystemPermissionManager {
  async function queryPermission(
    handle: FileSystemFileHandle | FileSystemDirectoryHandle,
    mode: 'read' | 'readwrite',
  ): Promise<FilesystemPermissionStatus> {
    const status = await handle.queryPermission({ mode });
    return status as FilesystemPermissionStatus;
  }

  async function requestPermission(
    handle: FileSystemFileHandle | FileSystemDirectoryHandle,
    mode: 'read' | 'readwrite',
  ): Promise<FilesystemPermissionStatus> {
    const status = await handle.requestPermission({ mode });
    return status as FilesystemPermissionStatus;
  }

  async function ensurePermission(
    handle: FileSystemFileHandle | FileSystemDirectoryHandle,
    mode: 'read' | 'readwrite',
  ): Promise<void> {
    let status = await queryPermission(handle, mode);

    if (status === 'granted') return;

    status = await requestPermission(handle, mode);

    if (status === 'granted') return;

    deps.eventBus.emit({
      eventId: deps.idGen(),
      runId: deps.runId,
      timestamp: deps.tsGen(),
      type: 'filesystem.permission_required',
      payload: {
        handleId: '',
        handleName: handle.name,
        skillId: '',
        mode,
      },
    });

    throw new FilesystemPermissionRequiredError('', handle.name, mode);
  }

  return { queryPermission, requestPermission, ensurePermission };
}
