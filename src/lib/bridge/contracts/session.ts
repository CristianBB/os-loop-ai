/**
 * Session handshake and refresh contracts.
 */

import type { BridgeCapabilityName } from './protocol';
import type { BridgeOsInfo } from './health';

// --- Client info (sent by web app) ---

export interface BridgeClientInfo {
  readonly app: 'osloop-web';
  readonly appVersion: string;
  readonly origin: string;
  readonly userAgent: string;
}

// --- Handshake request ---

export interface BridgeHandshakeRequest {
  readonly nonce: string;
  readonly client: BridgeClientInfo;
}

// --- Session info (returned by bridge) ---

export interface BridgeSessionInfo {
  readonly token: string;
  readonly expiresAt: string;
  readonly wsUrl: string;
  readonly httpBaseUrl: string;
}

// --- Handshake response ---

export interface BridgeHandshakeResponse {
  readonly protocolVersion: string;
  readonly bridgeVersion: string;
  readonly instanceId: string;
  readonly discoveryPort: number;
  readonly session: BridgeSessionInfo;
  readonly capabilities: readonly BridgeCapabilityName[];
  readonly os: BridgeOsInfo;
}

// --- Session refresh (same shapes) ---

export type BridgeSessionRefreshRequest = BridgeHandshakeRequest;
export type BridgeSessionRefreshResponse = BridgeHandshakeResponse;
