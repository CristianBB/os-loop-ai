import { BRIDGE_DEFAULT_PORT, BRIDGE_ROUTES } from '@/lib/bridge/contracts';

export interface BridgeConfig {
  readonly configuredPort: number;
}

function assertConfiguredPort(configuredPort: number): void {
  if (!Number.isInteger(configuredPort)) {
    throw new Error('configuredPort must be an integer');
  }

  if (configuredPort < 1024 || configuredPort > 65535) {
    throw new Error('configuredPort must be between 1024 and 65535');
  }
}

export function getDefaultBridgeConfig(): BridgeConfig {
  return { configuredPort: BRIDGE_DEFAULT_PORT };
}

export function createBridgeConfig(
  input: Partial<BridgeConfig> = {},
): BridgeConfig {
  const configuredPort = input.configuredPort ?? BRIDGE_DEFAULT_PORT;
  assertConfiguredPort(configuredPort);
  return { configuredPort };
}

export function buildBridgeOrigin(configuredPort: number): string {
  return `http://127.0.0.1:${createBridgeConfig({ configuredPort }).configuredPort}`;
}

export function buildBridgeHealthUrl(configuredPort: number): string {
  return `${buildBridgeOrigin(configuredPort)}${BRIDGE_ROUTES.HEALTH.path}`;
}

export function buildBridgeHandshakeUrl(configuredPort: number): string {
  return `${buildBridgeOrigin(configuredPort)}${BRIDGE_ROUTES.SESSION_HANDSHAKE.path}`;
}

export function buildBridgeRefreshUrl(configuredPort: number): string {
  return `${buildBridgeOrigin(configuredPort)}${BRIDGE_ROUTES.SESSION_REFRESH.path}`;
}

export { BRIDGE_DEFAULT_PORT };
