import type {
  UUIDv7,
  IsoDateString,
  McpServerConfig,
  McpServerConnectionStatus,
  McpServerCapabilities,
  McpTransportMode,
  McpDiscoveredTool,
  McpDiscoveredResource,
  McpDiscoveredPrompt,
} from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { McpCapabilityCacheRepository } from '@/lib/db/repositories/interfaces';
import type { McpRegistry } from '../registry/mcp-registry';
import type { McpTransport } from './mcp-transport-factory';
import type { McpTransportRouter } from '../routing/mcp-transport-router';
import type { BridgeMcpAdapter } from '@/lib/bridge/runtime/bridge-mcp-adapter';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';
import { PolicyApprovalRequiredError } from '@/lib/policy/errors';

export interface McpClient {
  connect(transport: McpTransport): Promise<void>;
  close(): Promise<void>;
  listTools(): Promise<{ tools: McpDiscoveredTool[] }>;
  listResources(): Promise<{ resources: McpDiscoveredResource[] }>;
  listPrompts(): Promise<{ prompts: McpDiscoveredPrompt[] }>;
  callTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<{
    content: Array<{ type: string; text?: string; [key: string]: unknown }>;
    isError?: boolean;
  }>;
}

export interface McpConnectionManagerDeps {
  registry: McpRegistry;
  capabilityCacheRepo: McpCapabilityCacheRepository;
  eventBus: RuntimeEventBus;
  resolveCredential: (bindingId: UUIDv7) => Promise<string | null>;
  createClient: (name: string) => McpClient;
  createTransport: (config: McpServerConfig, resolvedHeaders: Record<string, string>) => McpTransport;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  policyEngine?: UnifiedPolicyEngine;
  transportRouter?: McpTransportRouter;
  bridgeMcpAdapter?: BridgeMcpAdapter;
}

interface ServerConnection {
  client: McpClient;
  transport: McpTransport;
  config: McpServerConfig;
  status: McpServerConnectionStatus;
  capabilities: McpServerCapabilities | null;
  retryCount: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
  transportMode: McpTransportMode;
}

export interface McpConnectionManager {
  connect(serverId: UUIDv7): Promise<McpServerCapabilities>;
  disconnect(serverId: UUIDv7): Promise<void>;
  disconnectAll(): Promise<void>;
  getStatus(serverId: UUIDv7): McpServerConnectionStatus;
  getCapabilities(serverId: UUIDv7): McpServerCapabilities | null;
  getAllConnectedCapabilities(): Map<UUIDv7, { serverName: string; capabilities: McpServerCapabilities }>;
  connectEnabledServers(): Promise<void>;
  callTool(serverId: UUIDv7, toolName: string, args: Record<string, unknown>): Promise<unknown>;
}

export function createMcpConnectionManager(deps: McpConnectionManagerDeps): McpConnectionManager {
  const connections = new Map<string, ServerConnection>();

  async function resolveHeaders(config: McpServerConfig): Promise<Record<string, string>> {
    const resolved: Record<string, string> = {};
    for (const bindingId of config.credentialBindingIds) {
      const value = await deps.resolveCredential(bindingId);
      if (value) {
        resolved['Authorization'] = `Bearer ${value}`;
      }
    }
    return resolved;
  }

  async function discoverCapabilities(client: McpClient): Promise<McpServerCapabilities> {
    const [toolsResult, resourcesResult, promptsResult] = await Promise.all([
      client.listTools().catch(() => ({ tools: [] as McpDiscoveredTool[] })),
      client.listResources().catch(() => ({ resources: [] as McpDiscoveredResource[] })),
      client.listPrompts().catch(() => ({ prompts: [] as McpDiscoveredPrompt[] })),
    ]);

    return {
      tools: toolsResult.tools,
      resources: resourcesResult.resources,
      prompts: promptsResult.prompts,
    };
  }

  async function connect(serverId: UUIDv7): Promise<McpServerCapabilities> {
    const config = await deps.registry.getServer(serverId);
    if (!config) {
      throw new Error(`MCP server not found: ${serverId}`);
    }

    if (deps.policyEngine) {
      const decision = deps.policyEngine.evaluate('mcp.connect', {
        targetServerId: serverId,
        targetServerName: config.name,
        userInitiated: false,
      });
      if (decision.outcome === 'deny') {
        throw new Error(`Policy denied: ${decision.message}`);
      }
    }

    // Clean up existing connection if any, preserving retry state during reconnects
    const existing = connections.get(serverId);
    const isReconnecting = existing?.status === 'reconnecting';
    const preservedRetryCount = isReconnecting ? existing.retryCount : 0;
    if (existing) {
      if (existing.retryTimer) clearTimeout(existing.retryTimer);
      try { await existing.client.close(); } catch { /* ignore */ }
    }

    const resolvedTransportMode = deps.transportRouter
      ? deps.transportRouter.resolveTransportMode(config)
      : 'browser_direct' as McpTransportMode;

    const conn: ServerConnection = {
      client: deps.createClient(config.name),
      transport: null as unknown as McpTransport,
      config,
      status: 'connecting',
      capabilities: null,
      retryCount: preservedRetryCount,
      retryTimer: null,
      transportMode: resolvedTransportMode,
    };
    connections.set(serverId, conn);

    try {
      const resolvedHeaders = await resolveHeaders(config);
      conn.transport = deps.transportRouter
        ? deps.transportRouter.createTransport(config, resolvedHeaders)
        : deps.createTransport(config, resolvedHeaders);
      await conn.client.connect(conn.transport);
      conn.status = 'connected';
      conn.retryCount = 0;

      const capabilities = await discoverCapabilities(conn.client);
      conn.capabilities = capabilities;

      // Cache capabilities
      await deps.capabilityCacheRepo.deleteByServerId(serverId);
      await deps.capabilityCacheRepo.put({
        id: deps.idGen(),
        serverId,
        capabilities,
        discoveredAt: deps.tsGen(),
      });

      // Emit events
      const runId = deps.idGen();
      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId,
        timestamp: deps.tsGen(),
        type: 'mcp.server.connected',
        payload: {
          serverId,
          serverName: config.name,
          toolCount: capabilities.tools.length,
          resourceCount: capabilities.resources.length,
          promptCount: capabilities.prompts.length,
        },
      });

      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId,
        timestamp: deps.tsGen(),
        type: 'mcp.capabilities.discovered',
        payload: {
          serverId,
          serverName: config.name,
          toolCount: capabilities.tools.length,
          resourceCount: capabilities.resources.length,
          promptCount: capabilities.prompts.length,
        },
      });

      return capabilities;
    } catch (error) {
      conn.status = 'error';

      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId: deps.idGen(),
        timestamp: deps.tsGen(),
        type: 'mcp.server.error',
        payload: {
          serverId,
          serverName: config.name,
          error: error instanceof Error ? error.message : String(error),
        },
      });

      scheduleReconnect(serverId, conn, error);
      throw error;
    }
  }

  function isNonRetryableError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    // CORS errors, DNS failures, and policy denials won't resolve on retry
    return /CORS|cors|Failed to fetch|NetworkError|net::ERR_FAILED|Policy denied/.test(message);
  }

  function scheduleReconnect(serverId: UUIDv7, conn: ServerConnection, lastError?: unknown): void {
    const policy = conn.config.reconnectPolicy;

    // Auto-fallback: if CORS error on browser_direct and transport router is available,
    // flip to bridge_proxy for the next attempt
    if (
      isNonRetryableError(lastError) &&
      conn.transportMode === 'browser_direct' &&
      deps.transportRouter &&
      deps.bridgeMcpAdapter
    ) {
      conn.transportMode = 'bridge_proxy';
      // Reset retry count so bridge_proxy gets a fresh chance
      conn.retryCount = 0;
    }

    if (conn.retryCount >= policy.maxRetries || (isNonRetryableError(lastError) && conn.transportMode === 'browser_direct')) {
      conn.status = 'error';
      return;
    }

    conn.status = 'reconnecting';
    conn.retryCount++;

    const delay = Math.min(
      policy.baseDelayMs * Math.pow(2, conn.retryCount - 1),
      policy.maxDelayMs,
    );

    conn.retryTimer = setTimeout(() => {
      connect(serverId).catch(() => {
        // Reconnect failures are handled inside connect()
      });
    }, delay);
  }

  async function disconnect(serverId: UUIDv7): Promise<void> {
    const conn = connections.get(serverId);
    if (!conn) return;

    if (conn.retryTimer) clearTimeout(conn.retryTimer);

    try {
      await conn.client.close();
    } catch { /* ignore cleanup errors */ }

    const serverName = conn.config.name;
    connections.delete(serverId);

    deps.eventBus.emit({
      eventId: deps.idGen(),
      runId: deps.idGen(),
      timestamp: deps.tsGen(),
      type: 'mcp.server.disconnected',
      payload: {
        serverId,
        serverName,
        reason: 'manual',
      },
    });
  }

  async function disconnectAll(): Promise<void> {
    const serverIds = [...connections.keys()];
    await Promise.all(serverIds.map(id => disconnect(id as UUIDv7)));
  }

  function getStatus(serverId: UUIDv7): McpServerConnectionStatus {
    const conn = connections.get(serverId);
    return conn?.status ?? 'disconnected';
  }

  function getCapabilities(serverId: UUIDv7): McpServerCapabilities | null {
    const conn = connections.get(serverId);
    return conn?.capabilities ?? null;
  }

  function getAllConnectedCapabilities(): Map<UUIDv7, { serverName: string; capabilities: McpServerCapabilities }> {
    const result = new Map<UUIDv7, { serverName: string; capabilities: McpServerCapabilities }>();
    for (const [id, conn] of connections.entries()) {
      if (conn.status === 'connected' && conn.capabilities) {
        result.set(id as UUIDv7, {
          serverName: conn.config.name,
          capabilities: conn.capabilities,
        });
      }
    }
    return result;
  }

  async function connectEnabledServers(): Promise<void> {
    const enabled = await deps.registry.getEnabledServers();
    await Promise.allSettled(enabled.map(s => connect(s.id)));
  }

  async function callTool(
    serverId: UUIDv7,
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const conn = connections.get(serverId);
    if (!conn || conn.status !== 'connected') {
      throw new Error(`MCP server not connected: ${serverId}`);
    }

    if (deps.policyEngine) {
      const decision = deps.policyEngine.evaluate('mcp.call_tool', {
        targetServerId: serverId,
        targetServerName: conn.config.name,
        targetToolName: toolName,
        serverHealthy: conn.status === 'connected',
        userInitiated: false,
      });
      if (decision.outcome === 'deny') {
        throw new Error(`Policy denied: ${decision.message}`);
      }
      if (decision.outcome === 'require_user_approval') {
        throw new PolicyApprovalRequiredError(decision.reasonCode, decision.message);
      }
    }

    // Route through bridge adapter for bridge_proxy connections
    if (conn.transportMode === 'bridge_proxy' && deps.bridgeMcpAdapter) {
      const bridgeResult = await deps.bridgeMcpAdapter.callTool({
        serverId,
        toolName,
        args,
      });
      if ('ok' in bridgeResult && bridgeResult.ok) {
        return bridgeResult.result;
      }
      if ('ok' in bridgeResult && !bridgeResult.ok) {
        throw new Error(`Bridge MCP tool error: ${bridgeResult.error.message}`);
      }
      return bridgeResult;
    }

    const result = await conn.client.callTool({
      name: toolName,
      arguments: args,
    });

    if (result.isError) {
      const errorText = result.content
        .filter(c => c.type === 'text')
        .map(c => c.text)
        .join('\n');
      throw new Error(`MCP tool error: ${errorText || 'Unknown error'}`);
    }

    // Extract text content as the result
    const textParts = result.content
      .filter(c => c.type === 'text')
      .map(c => c.text);

    if (textParts.length === 1) {
      // Try to parse as JSON
      try {
        return JSON.parse(textParts[0]!);
      } catch {
        return textParts[0];
      }
    }

    return result.content;
  }

  return {
    connect,
    disconnect,
    disconnectAll,
    getStatus,
    getCapabilities,
    getAllConnectedCapabilities,
    connectEnabledServers,
    callTool,
  };
}
