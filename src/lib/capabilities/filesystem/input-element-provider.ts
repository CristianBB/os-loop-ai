/**
 * Input-element fallback provider for browsers without the File System Access API.
 * Uses <input type="file"> for file selection and <a download> for file saving.
 * Works in Firefox, Safari, and any browser — handles are ephemeral (in-memory only).
 */

import type { UUIDv7, IsoDateString, FileSystemHandleKind, FileSystemCapabilityProvider } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';
import { FilesystemHandleMissingError, FilesystemRelinkUnavailableError, FilesystemPickerCancelledError } from './errors';

/** Read file content as text, with fallback for environments where File.text() is unavailable */
function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

interface HandleRecord {
  id: UUIDv7;
  kind: FileSystemHandleKind;
  name: string;
  skillId: UUIDv7;
  file?: File;
  directoryFiles?: File[];
}

export interface InputElementProviderDeps {
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  runId: UUIDv7;
  policyEngine?: UnifiedPolicyEngine;
  createFileInput?: () => HTMLInputElement;
  createAnchorElement?: () => HTMLAnchorElement;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
}

function defaultCreateFileInput(): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'file';
  input.style.display = 'none';
  return input;
}

function defaultCreateAnchorElement(): HTMLAnchorElement {
  return document.createElement('a');
}

export function createInputElementProvider(deps: InputElementProviderDeps): FileSystemCapabilityProvider {
  const handles = new Map<string, HandleRecord>();
  const makeInput = deps.createFileInput ?? defaultCreateFileInput;
  const makeAnchor = deps.createAnchorElement ?? defaultCreateAnchorElement;
  const createObjURL = deps.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revokeObjURL = deps.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url));

  function pickFiles(options: { webkitdirectory?: boolean }): Promise<File[]> {
    return new Promise((resolve, reject) => {
      const input = makeInput();

      if (options.webkitdirectory) {
        (input as any).webkitdirectory = true;
      }

      input.addEventListener('change', () => {
        const files = input.files;
        if (!files || files.length === 0) {
          reject(new FilesystemPickerCancelledError());
          return;
        }
        resolve(Array.from(files));
      });

      input.click();
    });
  }

  async function openFile(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    const files = await pickFiles({});
    const file = files[0];
    const id = deps.idGen();

    handles.set(id, { id, kind: 'file', name: file.name, skillId, file });

    deps.eventBus.emit({
      eventId: deps.idGen(),
      runId: deps.runId,
      timestamp: deps.tsGen(),
      type: 'filesystem.handle_opened',
      payload: { handleId: id, name: file.name, kind: 'file', skillId },
    });

    return { handleId: id, name: file.name };
  }

  async function openDirectory(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    const files = await pickFiles({ webkitdirectory: true });

    // Extract directory name from webkitRelativePath (e.g., "my-folder/file.txt" → "my-folder")
    const firstPath = (files[0] as any).webkitRelativePath ?? files[0].name;
    const dirName = firstPath.split('/')[0] || 'directory';
    const id = deps.idGen();

    handles.set(id, { id, kind: 'directory', name: dirName, skillId, directoryFiles: files });

    deps.eventBus.emit({
      eventId: deps.idGen(),
      runId: deps.runId,
      timestamp: deps.tsGen(),
      type: 'filesystem.handle_opened',
      payload: { handleId: id, name: dirName, kind: 'directory', skillId },
    });

    return { handleId: id, name: dirName };
  }

  async function readFile(handleId: UUIDv7, skillId: UUIDv7): Promise<{ content: string; name: string }> {
    const record = handles.get(handleId);
    if (!record || !record.file) {
      throw new FilesystemHandleMissingError(handleId, 'read');
    }

    const content = await readFileAsText(record.file);
    return { content, name: record.name };
  }

  async function writeFile(
    handleId: UUIDv7,
    skillId: UUIDv7,
    data: string,
  ): Promise<{ bytesWritten: number; name: string }> {
    const record = handles.get(handleId);
    if (!record) {
      throw new FilesystemHandleMissingError(handleId, 'write');
    }

    const blob = new Blob([data], { type: 'application/octet-stream' });
    const url = createObjURL(blob);

    const anchor = makeAnchor();
    anchor.href = url;
    anchor.download = record.name;
    anchor.click();

    revokeObjURL(url);

    const encoder = new TextEncoder();
    return { bytesWritten: encoder.encode(data).byteLength, name: record.name };
  }

  async function listHandles(
    skillId: UUIDv7,
  ): Promise<Array<{ id: UUIDv7; kind: FileSystemHandleKind; name: string }>> {
    const result: Array<{ id: UUIDv7; kind: FileSystemHandleKind; name: string }> = [];
    for (const record of handles.values()) {
      if (record.skillId === skillId) {
        result.push({ id: record.id, kind: record.kind, name: record.name });
      }
    }
    return result;
  }

  async function relinkHandle(handleId: UUIDv7, _skillId: UUIDv7): Promise<{ relinked: boolean; name: string }> {
    throw new FilesystemRelinkUnavailableError(handleId);
  }

  return { openFile, openDirectory, readFile, writeFile, listHandles, relinkHandle };
}
