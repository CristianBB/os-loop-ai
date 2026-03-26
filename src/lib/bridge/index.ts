/**
 * Bridge module barrel export.
 *
 * The OS Loop Bridge is an optional native desktop companion that provides
 * OS-level capabilities (MCP stdio proxy, native filesystem, sleep prevention,
 * native scheduler) to the browser-based web app.
 */

// Contracts (types, constants, helpers)
export * from './contracts';

// Discovery
export { discoverBridge } from './discovery/bridge-discovery';
export type { BridgeDiscoveryResult, BridgeDiscoveryOptions } from './discovery/bridge-discovery';

// Session
export { createBridgeSessionManager } from './session/bridge-session-manager';
export type {
  BridgeSessionManager,
  BridgeSessionManagerDeps,
  BridgeSessionState,
} from './session/bridge-session-manager';

// HTTP Client
export { createBridgeHttpClient } from './client/bridge-http-client';
export type {
  BridgeHttpClient,
  BridgeHttpClientDeps,
} from './client/bridge-http-client';

// Events
export { createBridgeEventSource } from './events/bridge-event-source';
export type {
  BridgeEventSource,
  BridgeEventSourceDeps,
} from './events/bridge-event-source';

export { createBridgeEventRelay } from './events/bridge-event-relay';
export type {
  BridgeEventRelay,
  BridgeEventRelayDeps,
} from './events/bridge-event-relay';

// Protocol launch
export {
  launchBridgeProtocol,
  launchBridge,
  focusBridge,
  openBridgeSettings,
  ensureBridgeServer,
} from './protocol/bridge-protocol-launch';
export type { ProtocolLaunchDeps } from './protocol/bridge-protocol-launch';

// Runtime
export { createBridgeRuntime } from './runtime/bridge-runtime';
export type {
  BridgeRuntime,
  BridgeRuntimeDeps,
} from './runtime/bridge-runtime';

export { createBridgeMcpAdapter } from './runtime/bridge-mcp-adapter';
export type { BridgeMcpAdapter } from './runtime/bridge-mcp-adapter';
