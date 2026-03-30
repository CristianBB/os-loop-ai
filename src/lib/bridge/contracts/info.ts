/**
 * GET /api/v1/bridge/info and GET /api/v1/capabilities contracts.
 */

import type { BridgeCapabilityName, BridgePlatform } from './protocol';
import type { BridgeOsInfo } from './health';

export interface BridgeInfoResponse {
  readonly protocolVersion: string;
  readonly bridgeVersion: string;
  readonly instanceId: string;
  readonly capabilities: readonly BridgeCapabilityName[];
  readonly os: BridgeOsInfo;
  readonly platform: BridgePlatform;
}

export interface BridgeCapabilitiesResponse {
  readonly capabilities: readonly BridgeCapabilityName[];
}
