/**
 * Bridge module barrel export.
 *
 * The OS Loop Bridge is an optional native desktop companion that provides
 * OS-level capabilities (MCP stdio proxy, native filesystem, sleep prevention)
 * to the browser-based web app.
 */

// Contracts (types, constants, helpers)
export * from './contracts';

// Config
export {
  createBridgeConfig,
  getDefaultBridgeConfig,
  buildBridgeOrigin,
  buildBridgeHealthUrl,
  buildBridgeHandshakeUrl,
  buildBridgeRefreshUrl,
} from './config/bridge-config';
export type { BridgeConfig } from './config/bridge-config';

// Discovery
export { checkBridgeHealth } from './discovery/bridge-discovery';
export type { BridgeHealthCheckResult, BridgeHealthCheckOptions } from './discovery/bridge-discovery';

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

// Reconnect
export { createReconnectLoop } from './reconnect/bridge-reconnect-loop';
export type { ReconnectLoopDeps } from './reconnect/bridge-reconnect-loop';

// Runtime
export { createBridgeRuntime } from './runtime/bridge-runtime';
export type {
  BridgeRuntime,
  BridgeRuntimeDeps,
} from './runtime/bridge-runtime';

export { createBridgeMcpAdapter } from './runtime/bridge-mcp-adapter';
export type { BridgeMcpAdapter } from './runtime/bridge-mcp-adapter';
