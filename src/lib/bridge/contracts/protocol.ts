/**
 * Bridge protocol constants, enums, and helpers.
 */

// --- Protocol version ---

export const BRIDGE_PROTOCOL_VERSION = 'osloop.bridge.v1' as const;

// --- Discovery ---

export const BRIDGE_DISCOVERY_PORTS = [
  46321, 46322, 46323, 46324, 46325,
  46326, 46327, 46328, 46329, 46330,
] as const;

export type BridgeDiscoveryPort = (typeof BRIDGE_DISCOVERY_PORTS)[number];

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
  | 'scheduler'
  | 'health'
  | 'version';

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

// --- Allowed origins ---

export const BRIDGE_ALLOWED_ORIGINS = {
  development: (origin: string): boolean =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin),
  production: ['https://osloop.ai', 'https://www.osloop.ai'] as readonly string[],
} as const;
