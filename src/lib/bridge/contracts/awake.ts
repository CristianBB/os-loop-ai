/**
 * Awake (sleep prevention) route contracts.
 */

export type BridgeAwakeMode = 'prevent-app-suspension' | 'prevent-display-sleep';

// --- GET /api/v1/awake/status ---

export interface BridgeAwakeStatusResponse {
  readonly active: boolean;
  readonly mode: BridgeAwakeMode | null;
  readonly lockId: string | null;
  readonly reason: string | null;
}

// --- POST /api/v1/awake/acquire ---

export interface BridgeAwakeAcquireRequest {
  readonly mode: BridgeAwakeMode;
  readonly reason: string;
  readonly runId: string | null;
}

export interface BridgeAwakeAcquireResponse {
  readonly active: true;
  readonly mode: BridgeAwakeMode;
  readonly lockId: string;
}

// --- POST /api/v1/awake/release ---

export interface BridgeAwakeReleaseRequest {
  readonly lockId: string;
}

export interface BridgeAwakeReleaseResponse {
  readonly released: true;
}
