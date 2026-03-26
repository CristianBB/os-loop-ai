/**
 * MCP proxy route contracts.
 */

// --- Transport types (bridge supports stdio/custom beyond browser-native) ---

export type BridgeMcpTransportType = 'streamable_http' | 'sse' | 'stdio' | 'custom';

export type BridgeMcpBrowserCompatibility = 'unknown' | 'compatible' | 'incompatible';

export type BridgeMcpServerStatus = 'configured' | 'connected' | 'disconnected' | 'error';

// --- Server ---

export interface BridgeMcpServer {
  readonly id: string;
  readonly displayName: string;
  readonly transportType: BridgeMcpTransportType;
  readonly endpoint: string;
  readonly status: BridgeMcpServerStatus;
  readonly browserCompatibility: BridgeMcpBrowserCompatibility;
  readonly lastError: string | null;
}

// --- GET /api/v1/mcp/servers ---

export interface BridgeMcpServerListResponse {
  readonly servers: readonly BridgeMcpServer[];
}

// --- POST /api/v1/mcp/servers ---

export interface BridgeMcpServerCreateRequest {
  readonly id: string;
  readonly displayName: string;
  readonly transportType: BridgeMcpTransportType;
  readonly endpoint: string;
  readonly browserCompatibility: BridgeMcpBrowserCompatibility;
}

// --- PATCH /api/v1/mcp/servers/:serverId ---

export interface BridgeMcpServerUpdateRequest {
  readonly displayName?: string;
  readonly transportType?: BridgeMcpTransportType;
  readonly endpoint?: string;
  readonly browserCompatibility?: BridgeMcpBrowserCompatibility;
}

// --- POST /api/v1/mcp/servers/:serverId/connect ---
// POST /api/v1/mcp/servers/:serverId/disconnect ---
// GET /api/v1/mcp/servers/:serverId/capabilities ---

export interface BridgeMcpServerCapabilitiesResponse {
  readonly tools: readonly { name: string; description: string; inputSchema: Record<string, unknown> }[];
  readonly resources: readonly { uri: string; name: string; description: string; mimeType: string | null }[];
  readonly prompts: readonly { name: string; description: string; arguments: readonly { name: string; description: string; required: boolean }[] }[];
}

// --- POST /api/v1/mcp/call ---

export interface BridgeMcpCallRequest {
  readonly serverId: string;
  readonly toolName: string;
  readonly args: Record<string, unknown>;
}

export type BridgeMcpCallResponse =
  | { readonly ok: true; readonly result: Record<string, unknown> }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };
