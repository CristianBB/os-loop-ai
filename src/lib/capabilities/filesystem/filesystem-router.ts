/**
 * Filesystem router — routes file operations to browser or bridge backend
 * based on availability, preference, and handle origin.
 */

import type { UUIDv7, IsoDateString, FileSystemHandleKind, FileSystemCapabilityProvider } from '@/types';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { HandleSourceRecord } from './bridge-target-mapper';
import { mapBridgeTargetToHandle, mapBrowserHandleToSource } from './bridge-target-mapper';

export interface FilesystemRouterDeps {
  readonly browserProvider: FileSystemCapabilityProvider;
  readonly bridgeClient: BridgeHttpClient | null;
  readonly getBridgeAvailable: () => boolean;
  readonly getPreference: () => BridgeCapabilityPreference;
  readonly isBrowserApiAvailable: () => boolean;
  readonly eventBus: RuntimeEventBus;
  readonly idGen: () => UUIDv7;
  readonly tsGen: () => IsoDateString;
  readonly runId: UUIDv7;
}

export function createFilesystemRouter(deps: FilesystemRouterDeps): FileSystemCapabilityProvider {
  const handleSources = new Map<string, HandleSourceRecord>();

  function shouldUseBridge(): boolean {
    const pref = deps.getPreference();
    const available = deps.getBridgeAvailable() && deps.bridgeClient !== null;
    if (pref === 'prefer_browser') return false;
    if (pref === 'prefer_bridge') return available;
    // auto: prefer native browser API, fall back to bridge when API unavailable
    if (!deps.isBrowserApiAvailable()) return available;
    return false;
  }

  async function openFile(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    if (shouldUseBridge()) {
      const response = await deps.bridgeClient!.selectFilesystem({ kind: 'file', multiple: false });
      const target = response.targets[0];
      const record = mapBridgeTargetToHandle(target, deps.idGen);
      handleSources.set(record.handleId, record);
      return { handleId: record.handleId, name: record.name };
    }

    const result = await deps.browserProvider.openFile(skillId);
    const record = mapBrowserHandleToSource(result.handleId, 'file', result.name);
    handleSources.set(record.handleId, record);
    return result;
  }

  async function openDirectory(skillId: UUIDv7): Promise<{ handleId: UUIDv7; name: string }> {
    if (shouldUseBridge()) {
      const response = await deps.bridgeClient!.selectFilesystem({ kind: 'directory', multiple: false });
      const target = response.targets[0];
      const record = mapBridgeTargetToHandle(target, deps.idGen);
      handleSources.set(record.handleId, record);
      return { handleId: record.handleId, name: record.name };
    }

    const result = await deps.browserProvider.openDirectory(skillId);
    const record = mapBrowserHandleToSource(result.handleId, 'directory', result.name);
    handleSources.set(record.handleId, record);
    return result;
  }

  async function readFile(handleId: UUIDv7, skillId: UUIDv7): Promise<{ content: string; name: string }> {
    const source = handleSources.get(handleId);

    if (source?.source === 'bridge' && source.bridgeTargetId && deps.bridgeClient) {
      const response = await deps.bridgeClient.readFilesystem({
        targetId: source.bridgeTargetId,
        encoding: 'utf-8',
      });
      return { content: response.content, name: source.name };
    }

    return deps.browserProvider.readFile(handleId, skillId);
  }

  async function writeFile(
    handleId: UUIDv7,
    skillId: UUIDv7,
    data: string,
  ): Promise<{ bytesWritten: number; name: string }> {
    const source = handleSources.get(handleId);

    if (source?.source === 'bridge' && source.bridgeTargetId && deps.bridgeClient) {
      await deps.bridgeClient.writeFilesystem({
        targetId: source.bridgeTargetId,
        content: data,
        encoding: 'utf-8',
      });
      const encoder = new TextEncoder();
      return { bytesWritten: encoder.encode(data).byteLength, name: source.name };
    }

    return deps.browserProvider.writeFile(handleId, skillId, data);
  }

  async function listHandles(
    skillId: UUIDv7,
  ): Promise<Array<{ id: UUIDv7; kind: FileSystemHandleKind; name: string }>> {
    const browserHandles = await deps.browserProvider.listHandles(skillId);

    // Include bridge-origin handles tracked by this router
    const bridgeHandles: Array<{ id: UUIDv7; kind: FileSystemHandleKind; name: string }> = [];
    for (const record of handleSources.values()) {
      if (record.source === 'bridge') {
        bridgeHandles.push({
          id: record.handleId,
          kind: record.kind,
          name: record.name,
        });
      }
    }

    return [...browserHandles, ...bridgeHandles];
  }

  async function relinkHandle(
    handleId: UUIDv7,
    skillId: UUIDv7,
  ): Promise<{ relinked: boolean; name: string }> {
    const source = handleSources.get(handleId);

    if (source?.source === 'bridge') {
      // Bridge targets don't need relinking — they remain valid as long as bridge is available
      return { relinked: deps.getBridgeAvailable(), name: source.name };
    }

    return deps.browserProvider.relinkHandle(handleId, skillId);
  }

  return { openFile, openDirectory, readFile, writeFile, listHandles, relinkHandle };
}
