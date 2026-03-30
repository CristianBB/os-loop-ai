/**
 * Maps bridge filesystem targets to synthetic handle records
 * for use by the filesystem router.
 */

import type { UUIDv7, IsoDateString, FileSystemHandleKind } from '@/types';
import type { BridgeFilesystemTarget } from '@/lib/bridge/contracts';

export interface HandleSourceRecord {
  readonly handleId: UUIDv7;
  readonly source: 'browser' | 'bridge';
  readonly bridgeTargetId?: string;
  readonly kind: FileSystemHandleKind;
  readonly name: string;
}

/**
 * Maps a bridge filesystem target to a synthetic handle source record.
 */
export function mapBridgeTargetToHandle(
  target: BridgeFilesystemTarget,
  idGen: () => UUIDv7,
): HandleSourceRecord {
  return {
    handleId: idGen(),
    source: 'bridge',
    bridgeTargetId: target.id,
    kind: target.kind,
    name: target.name,
  };
}

/**
 * Maps a browser-origin handle to a source record.
 */
export function mapBrowserHandleToSource(
  handleId: UUIDv7,
  kind: FileSystemHandleKind,
  name: string,
): HandleSourceRecord {
  return {
    handleId,
    source: 'browser',
    kind,
    name,
  };
}
