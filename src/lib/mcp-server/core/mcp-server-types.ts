import type { UUIDv7, IsoDateString } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

// --- JSON-RPC 2.0 ---

export interface McpJsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}

export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

// --- Transport ---

export interface McpServerTransport {
  onMessage(handler: (message: McpJsonRpcRequest) => void): void;
  send(message: McpJsonRpcResponse): void;
  close(): void;
}

// --- Tool definitions ---

export interface McpServerToolResult {
  content: Array<{ type: string; text?: string }>;
  isError?: boolean;
}

export interface McpServerToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => Promise<McpServerToolResult>;
}

// --- Resource definitions ---

export interface McpServerResourceResult {
  contents: Array<{ uri: string; mimeType: string; text: string }>;
}

export interface McpServerResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  handler: () => Promise<McpServerResourceResult>;
}

// --- Firewall ---

export interface FirewallDecision {
  allowed: boolean;
  reason: string;
}

export interface FirewallRule {
  evaluate(request: { type: 'tool' | 'resource'; name: string }): FirewallDecision | null;
}

export interface CapabilityFirewall {
  checkToolAccess(toolName: string): FirewallDecision;
  checkResourceAccess(uri: string): FirewallDecision;
}

export interface CapabilityFirewallDeps {
  allowedTools: Set<string>;
  allowedResources: Set<string>;
  customRules?: FirewallRule[];
}

// --- Server ---

export interface LocalMcpServer {
  start(): void;
  stop(): void;
  registerTool(tool: McpServerToolDefinition): void;
  registerResource(resource: McpServerResourceDefinition): void;
}

export interface LocalMcpServerDeps {
  transport: McpServerTransport;
  firewall: CapabilityFirewall;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  policyEngine?: import('@/lib/policy/types').UnifiedPolicyEngine;
}
