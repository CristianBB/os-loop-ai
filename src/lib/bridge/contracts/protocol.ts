/**
 * Bridge protocol constants, enums, and helpers.
 */

// --- Protocol version ---

export const BRIDGE_PROTOCOL_VERSION = 'osloop.bridge.v1' as const;

// --- Default port ---

export const BRIDGE_DEFAULT_PORT = 47832 as const;

// --- API paths ---

export const BRIDGE_API_BASE = '/api/v1' as const;
export const BRIDGE_WS_PATH = '/ws/v1/events' as const;
export const BRIDGE_AUTH_HEADER = 'X-OSLOOP-BRIDGE-TOKEN' as const;

// --- Platform ---

export type BridgePlatform = 'macos' | 'windows' | 'linux';

// --- Capabilities ---

export type BridgeCapabilityName =
  | 'mcp_proxy'
  | 'filesystem'
  | 'awake'
  | 'system_info'
  | 'system_tools'
  | 'tool_install_recipes'
  | 'health'
  | 'version'
  | 'command_permissions'
  | 'tray_mode';

// --- Custom protocol ---

export type BridgeCustomProtocolAction = 'open' | 'focus' | 'ensure-server' | 'settings';

export function buildCustomProtocolUrl(
  action: BridgeCustomProtocolAction,
  params?: Record<string, string>,
): string {
  const base = `osloop://${action}`;
  if (!params || Object.keys(params).length === 0) return base;
  const search = new URLSearchParams(params).toString();
  return `${base}?${search}`;
}

// --- Download URLs ---

export const BRIDGE_DOWNLOAD_URLS: Readonly<Record<BridgePlatform, string>> = {
  macos: 'https://downloads.osloop.ai/bridge/latest/osloop-bridge-macos-universal.dmg',
  windows: 'https://downloads.osloop.ai/bridge/latest/osloop-bridge-windows-x64.msi',
  linux: 'https://downloads.osloop.ai/bridge/latest/osloop-bridge-linux-x64.AppImage',
} as const;

// --- Bridge status ---

export type BridgeStatus =
  | 'unknown'
  | 'not_installed'
  | 'not_running'
  | 'available'
  | 'outdated'
  | 'handshake_failed'
  | 'session_expired';

export const BRIDGE_STATUS_VALUES: readonly BridgeStatus[] = [
  'unknown',
  'not_installed',
  'not_running',
  'available',
  'outdated',
  'handshake_failed',
  'session_expired',
] as const;

export interface BridgeStatusInput {
  readonly discoveryResult: { protocolVersion: string } | null;
  readonly sessionState: 'idle' | 'handshaking' | 'active' | 'refreshing' | 'expired' | 'error';
  readonly errorCode: string | null;
}

export function deriveBridgeStatus(input: BridgeStatusInput): BridgeStatus {
  // No discovery attempted yet
  if (input.discoveryResult === null && input.sessionState === 'idle' && input.errorCode === null) {
    return 'unknown';
  }

  // Discovery failed — no bridge found
  if (input.discoveryResult === null) {
    return 'not_installed';
  }

  // Protocol version mismatch
  if (input.discoveryResult.protocolVersion !== BRIDGE_PROTOCOL_VERSION) {
    return 'outdated';
  }

  // Session expired
  if (input.sessionState === 'expired') {
    return 'session_expired';
  }

  // Error states
  if (input.sessionState === 'error') {
    if (input.errorCode === 'SESSION_EXPIRED') return 'session_expired';
    if (input.errorCode === 'HANDSHAKE_FAILED') return 'handshake_failed';
    return 'handshake_failed';
  }

  // Active/refreshing session
  if (input.sessionState === 'active' || input.sessionState === 'refreshing') {
    return 'available';
  }

  // Handshaking or idle with valid discovery — bridge is reachable
  return 'available';
}

// --- Bridge activation state ---

export type BridgeActivationState =
  | 'not_configured'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'manually_disconnected';

// --- Allowed origins ---

export const BRIDGE_ALLOWED_ORIGINS = {
  development: (origin: string): boolean =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin),
  production: ['https://osloop.ai', 'https://www.osloop.ai'] as readonly string[],
} as const;
