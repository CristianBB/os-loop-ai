/**
 * Filesystem route contracts.
 */

export type BridgeFilesystemTargetKind = 'file' | 'directory';
export type BridgeFilesystemEncoding = 'utf-8' | 'base64';

// --- Target ---

export interface BridgeFilesystemTarget {
  readonly id: string;
  readonly kind: BridgeFilesystemTargetKind;
  readonly name: string;
  readonly pathHint: string | null;
  readonly writable: boolean;
}

// --- GET /api/v1/filesystem/targets ---

export interface BridgeFilesystemTargetListResponse {
  readonly targets: readonly BridgeFilesystemTarget[];
}

// --- POST /api/v1/filesystem/select ---

export interface BridgeFilesystemSelectRequest {
  readonly kind: BridgeFilesystemTargetKind;
  readonly multiple: boolean;
}

export interface BridgeFilesystemSelectResponse {
  readonly targets: readonly BridgeFilesystemTarget[];
}

// --- POST /api/v1/filesystem/read ---

export interface BridgeFilesystemReadRequest {
  readonly targetId: string;
  readonly encoding: BridgeFilesystemEncoding;
}

export interface BridgeFilesystemReadResponse {
  readonly targetId: string;
  readonly content: string;
  readonly encoding: BridgeFilesystemEncoding;
}

// --- POST /api/v1/filesystem/write ---

export interface BridgeFilesystemWriteRequest {
  readonly targetId: string;
  readonly content: string;
  readonly encoding: BridgeFilesystemEncoding;
}

export interface BridgeFilesystemWriteResponse {
  readonly written: true;
}
