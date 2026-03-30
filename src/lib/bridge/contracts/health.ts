/**
 * GET /api/v1/health response contract.
 */

import type { BridgeCapabilityName, BridgePlatform } from './protocol';

export interface BridgeOsInfo {
  readonly platform: BridgePlatform;
  readonly arch: string;
}

export interface BridgeHealthResponse {
  readonly protocolVersion: string;
  readonly bridgeVersion: string;
  readonly status: 'available';
  readonly instanceId: string;
  readonly discoveryPort: number;
  readonly capabilities: readonly BridgeCapabilityName[];
  readonly os: BridgeOsInfo;
}
