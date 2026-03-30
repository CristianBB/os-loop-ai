import type { IsoDateString, UUIDv7, Timestamped } from './common';

// --- Transport and connection ---

export type McpTransportType = 'streamable-http' | 'sse';

/**
 * Transport mode controls whether the MCP connection goes through
 * the browser directly or through the bridge proxy.
 */
export type McpTransportMode = 'browser_direct' | 'bridge_proxy';

export type McpServerConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface McpReconnectPolicy {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

// --- Server configuration ---

export interface McpServerConfig extends Timestamped {
  readonly id: UUIDv7;
  name: string;
  url: string;
  transportType: McpTransportType;
  enabled: boolean;
  headers: Record<string, string>;
  credentialBindingIds: UUIDv7[];
  reconnectPolicy: McpReconnectPolicy;
  transportMode?: McpTransportMode;
}

// --- Discovered capabilities ---

export interface McpDiscoveredTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpDiscoveredResource {
  uri: string;
  name: string;
  description: string;
  mimeType: string | null;
}

export interface McpDiscoveredPrompt {
  name: string;
  description: string;
  arguments: Array<{ name: string; description: string; required: boolean }>;
}

export interface McpServerCapabilities {
  tools: McpDiscoveredTool[];
  resources: McpDiscoveredResource[];
  prompts: McpDiscoveredPrompt[];
}

// --- Capability cache ---

export interface McpCapabilityCacheRecord {
  readonly id: UUIDv7;
  serverId: UUIDv7;
  capabilities: McpServerCapabilities;
  discoveredAt: IsoDateString;
}

// --- Audit ---

export interface McpToolCallAuditEntry {
  serverId: UUIDv7;
  serverName: string;
  toolName: string;
  argsSanitized: Record<string, unknown>;
  resultSummary: string;
  duration: number;
  timestamp: IsoDateString;
  success: boolean;
  error: string | null;
}
