/**
 * Custom protocol launch — triggers osloop:// URLs to interact with the native bridge app.
 */

import { buildCustomProtocolUrl, type BridgeCustomProtocolAction } from '../contracts';

export interface ProtocolLaunchDeps {
  readonly setLocation: (url: string) => void;
}

const defaultDeps: ProtocolLaunchDeps = {
  setLocation: (url: string) => {
    window.location.href = url;
  },
};

export function launchBridgeProtocol(
  action: BridgeCustomProtocolAction,
  params?: Record<string, string>,
  deps: ProtocolLaunchDeps = defaultDeps,
): void {
  const url = buildCustomProtocolUrl(action, params);
  deps.setLocation(url);
}

export function launchBridge(deps: ProtocolLaunchDeps = defaultDeps): void {
  launchBridgeProtocol('open', undefined, deps);
}

export function focusBridge(deps: ProtocolLaunchDeps = defaultDeps): void {
  launchBridgeProtocol('focus', undefined, deps);
}

export function openBridgeSettings(deps: ProtocolLaunchDeps = defaultDeps): void {
  launchBridgeProtocol('settings', undefined, deps);
}

export function ensureBridgeServer(
  nonce: string,
  deps: ProtocolLaunchDeps = defaultDeps,
): void {
  launchBridgeProtocol('ensure-server', { nonce }, deps);
}
