/**
 * MCP transport router — decides whether each MCP server connection
 * should go through browser_direct or bridge_proxy mode.
 */

import type { McpServerConfig, McpTransportMode } from '@/types';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { McpTransport } from '../connection-manager/mcp-transport-factory';
import type { BridgeMcpAdapter } from '@/lib/bridge/runtime/bridge-mcp-adapter';
import type { BridgeMcpServer, BridgeMcpBrowserCompatibility } from '@/lib/bridge/contracts';
import { createBridgeProxyTransport } from './bridge-proxy-transport';

export interface McpTransportRouterDeps {
  readonly browserTransportFactory: (config: McpServerConfig, resolvedHeaders: Record<string, string>) => McpTransport;
  readonly bridgeMcpAdapter: BridgeMcpAdapter | null;
  readonly getBridgeAvailable: () => boolean;
  readonly getPreference: () => BridgeCapabilityPreference;
  readonly getBridgeServerCompatibility: (serverId: string) => BridgeMcpBrowserCompatibility | null;
}

export interface McpTransportRouter {
  resolveTransportMode(config: McpServerConfig): McpTransportMode;
  createTransport(config: McpServerConfig, resolvedHeaders: Record<string, string>): McpTransport;
}

export function createMcpTransportRouter(deps: McpTransportRouterDeps): McpTransportRouter {
  function resolveTransportMode(config: McpServerConfig): McpTransportMode {
    // Explicit config takes precedence
    if (config.transportMode) return config.transportMode;

    const pref = deps.getPreference();
    const bridgeOk = deps.getBridgeAvailable() && deps.bridgeMcpAdapter !== null;

    if (pref === 'prefer_browser') return 'browser_direct';
    if (pref === 'prefer_bridge' && bridgeOk) return 'bridge_proxy';

    // auto: check browser compatibility from bridge server info
    if (pref === 'auto' && bridgeOk) {
      const compat = deps.getBridgeServerCompatibility(config.id);
      if (compat === 'incompatible') return 'bridge_proxy';
    }

    return 'browser_direct';
  }

  function createTransport(config: McpServerConfig, resolvedHeaders: Record<string, string>): McpTransport {
    const mode = resolveTransportMode(config);

    if (mode === 'bridge_proxy' && deps.bridgeMcpAdapter) {
      return createBridgeProxyTransport({
        adapter: deps.bridgeMcpAdapter,
        serverId: config.id,
      });
    }

    return deps.browserTransportFactory(config, resolvedHeaders);
  }

  return { resolveTransportMode, createTransport };
}
