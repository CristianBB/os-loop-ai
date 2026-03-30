/**
 * Bridge proxy transport — McpTransport implementation that delegates
 * connect/disconnect to the bridge MCP adapter.
 */

import type { McpTransport } from '../connection-manager/mcp-transport-factory';
import type { BridgeMcpAdapter } from '@/lib/bridge/runtime/bridge-mcp-adapter';

export interface BridgeProxyTransportDeps {
  readonly adapter: BridgeMcpAdapter;
  readonly serverId: string;
}

/**
 * Creates an McpTransport that routes through the bridge proxy.
 * The bridge handles the actual server connection (stdio, custom, etc.).
 */
export function createBridgeProxyTransport(deps: BridgeProxyTransportDeps): McpTransport {
  return {
    async start(): Promise<void> {
      await deps.adapter.connectServer(deps.serverId);
    },

    async close(): Promise<void> {
      await deps.adapter.disconnectServer(deps.serverId);
    },
  };
}
