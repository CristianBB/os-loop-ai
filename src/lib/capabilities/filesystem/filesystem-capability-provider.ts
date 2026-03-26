import type {
  UUIDv7,
  IsoDateString,
  FileSystemCapabilityProvider,
  FilesystemPermissionManager,
  FileSystemHandleKind,
} from '@/types';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';
import { PolicyDeniedError, PolicyApprovalRequiredError } from '@/lib/policy/errors';
import { FilesystemHandleMissingError } from './errors';

export { PolicyDeniedError, PolicyApprovalRequiredError };

export interface FileSystemCapabilityProviderDeps {
  handleRepo: FilesystemHandleRepository;
  permissionManager: FilesystemPermissionManager;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  runId: UUIDv7;
  showOpenFilePicker: () => Promise<FileSystemFileHandle[]>;
  showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
  policyEngine: UnifiedPolicyEngine;
}

export function createFileSystemCapabilityProvider(
  deps: FileSystemCapabilityProviderDeps,
): FileSystemCapabilityProvider {
  function enforcePolicyDecision(decision: import('@/lib/policy/types').PolicyDecision): void {
    if (decision.outcome === 'deny') {
      throw new PolicyDeniedError(decision.reasonCode, decision.message);
    }
    if (decision.outcome === 'require_user_approval') {
      throw new PolicyApprovalRequiredError(decision.reasonCode, decision.message);
    }
  }

  async function openFile(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    if (deps.policyEngine) {
      const decision = deps.policyEngine.evaluate('filesystem.open', {
        skillId,
        agentRunId: deps.runId,
        userInitiated: true,
      });
      enforcePolicyDecision(decision);
    }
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
    deps.eventBus.emit({
      eventId: deps.idGen(),
      runId: deps.runId,
      timestamp: deps.tsGen(),
      type: 'filesystem.handle_opened',
      payload: { handleId: id, name: fileHandle.name, kind: 'file', skillId },
    });
    return { handleId: id, name: fileHandle.name };
  }

  async function openDirectory(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    if (deps.policyEngine) {
      const decision = deps.policyEngine.evaluate('filesystem.open', {
        skillId,
        agentRunId: deps.runId,
        userInitiated: true,
      });
      enforcePolicyDecision(decision);
    }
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
    deps.eventBus.emit({
      eventId: deps.idGen(),
      runId: deps.runId,
      timestamp: deps.tsGen(),
      type: 'filesystem.handle_opened',
      payload: { handleId: id, name: dirHandle.name, kind: 'directory', skillId },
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

    const readDecision = deps.policyEngine.evaluate('filesystem.read', {
      skillId,
      agentRunId: deps.runId,
      userInitiated: false,
      targetHandleId: handleId,
      targetHandleSkillIds: record.grantedToSkillIds,
    });
    enforcePolicyDecision(readDecision);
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

    const writeDecision = deps.policyEngine.evaluate('filesystem.write', {
      skillId,
      agentRunId: deps.runId,
      userInitiated: false,
      targetHandleId: handleId,
      targetHandleSkillIds: record.grantedToSkillIds,
    });
    enforcePolicyDecision(writeDecision);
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

  async function relinkHandle(
    handleId: UUIDv7,
    skillId: UUIDv7,
  ): Promise<{ relinked: boolean; name: string }> {
    const record = await deps.handleRepo.get(handleId);
    if (!record) {
      throw new FilesystemHandleMissingError(handleId, 'relink');
    }

    const relinkDecision = deps.policyEngine.evaluate('filesystem.relink', {
      skillId,
      agentRunId: deps.runId,
      userInitiated: false,
      targetHandleId: handleId,
      targetHandleSkillIds: record.grantedToSkillIds,
    });
    enforcePolicyDecision(relinkDecision);

    // Re-request permission for the handle
    const mode = record.kind === 'file' ? 'readwrite' : 'read';
    const permStatus = await deps.permissionManager.requestPermission(record.handle, mode);

    if (permStatus !== 'granted') {
      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId: deps.runId,
        timestamp: deps.tsGen(),
        type: 'filesystem.permission_required',
        payload: { handleId, handleName: record.name, skillId, mode },
      });
      return { relinked: false, name: record.name };
    }

    return { relinked: true, name: record.name };
  }

  return { openFile, openDirectory, readFile, writeFile, listHandles, relinkHandle };
}
