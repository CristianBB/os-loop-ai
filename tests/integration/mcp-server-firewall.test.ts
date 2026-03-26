import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createLocalMcpServer } from '@/lib/mcp-server/core/local-mcp-server';
import { createCapabilityFirewall } from '@/lib/mcp-server/firewall/capability-firewall';
import type {
  McpServerTransport,
  McpJsonRpcRequest,
  McpJsonRpcResponse,
  McpServerToolResult,
} from '@/lib/mcp-server/core/mcp-server-types';
import type { UnifiedPolicyEngine, PolicyDecision } from '@/lib/policy/types';

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

function makeMockTransport(): McpServerTransport & {
  sentMessages: McpJsonRpcResponse[];
  handler: ((msg: McpJsonRpcRequest) => void) | null;
} {
  const transport = {
    sentMessages: [] as McpJsonRpcResponse[],
    handler: null as ((msg: McpJsonRpcRequest) => void) | null,
    onMessage(h: (msg: McpJsonRpcRequest) => void) { transport.handler = h; },
    send(msg: McpJsonRpcResponse) { transport.sentMessages.push(msg); },
    close() {},
  };
  return transport;
}

function makeRequest(id: number, method: string, params?: Record<string, unknown>): McpJsonRpcRequest {
  return { jsonrpc: '2.0', id, method, ...(params ? { params } : {}) };
}

describe('MCP Server Firewall Integration', () => {
  let transport: ReturnType<typeof makeMockTransport>;
  let eventBus: RuntimeEventBus;
  let events: RuntimeEvent[];

  beforeEach(() => {
    counter = 0;
    transport = makeMockTransport();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    events = [];
    eventBus.subscribeAll((e) => events.push(e));
  });

  it('firewall blocks tool call for non-allowed tool', async () => {
    const firewall = createCapabilityFirewall({
      allowedTools: new Set(['safe_tool']),
      allowedResources: new Set(),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen,
      tsGen,
    });

    server.registerTool({
      name: 'safe_tool',
      description: 'Allowed',
      inputSchema: {},
      handler: async () => ({ content: [{ type: 'text', text: 'ok' }] }),
    });
    server.registerTool({
      name: 'blocked_tool',
      description: 'Not allowed',
      inputSchema: {},
      handler: async () => ({ content: [{ type: 'text', text: 'should not run' }] }),
    });

    server.start();

    // Call blocked tool
    transport.handler!(makeRequest(1, 'tools/call', { name: 'blocked_tool', arguments: {} }));
    await new Promise((r) => setTimeout(r, 10));

    const errorResponse = transport.sentMessages.find((m) => m.id === 1);
    expect(errorResponse?.error).toBeDefined();
    expect(errorResponse!.error!.message).toContain('not in allowlist');

    const denied = events.filter((e) => e.type === 'mcp-server.tool.denied');
    expect(denied).toHaveLength(1);
    expect(denied[0].payload.toolName).toBe('blocked_tool');
  });

  it('firewall blocks resource read for non-allowed resource', async () => {
    const firewall = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(['osloop://allowed']),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen,
      tsGen,
    });

    server.registerResource({
      uri: 'osloop://blocked',
      name: 'Blocked Resource',
      description: 'Not allowed',
      mimeType: 'text/plain',
      handler: async () => ({ contents: [{ uri: 'osloop://blocked', mimeType: 'text/plain', text: 'secret' }] }),
    });

    server.start();

    transport.handler!(makeRequest(2, 'resources/read', { uri: 'osloop://blocked' }));
    await new Promise((r) => setTimeout(r, 10));

    const errorResponse = transport.sentMessages.find((m) => m.id === 2);
    expect(errorResponse?.error).toBeDefined();

    const denied = events.filter((e) => e.type === 'mcp-server.resource.denied');
    expect(denied).toHaveLength(1);
    expect(denied[0].payload.uri).toBe('osloop://blocked');
  });

  it('policy engine denies tool that firewall allows', async () => {
    const firewall = createCapabilityFirewall({
      allowedTools: new Set(['sensitive_tool']),
      allowedResources: new Set(),
    });

    const denyPolicyEngine: UnifiedPolicyEngine = {
      evaluate: (_action, context) => ({
        outcome: 'deny',
        reasonCode: 'policy_blocked',
        message: `Tool ${context?.targetToolName} blocked by policy`,
        matchedRule: 'test_deny_rule',
      }) as PolicyDecision,
    };

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen,
      tsGen,
      policyEngine: denyPolicyEngine,
    });

    server.registerTool({
      name: 'sensitive_tool',
      description: 'Policy will block this',
      inputSchema: {},
      handler: async () => ({ content: [{ type: 'text', text: 'should not run' }] }),
    });

    server.start();

    transport.handler!(makeRequest(3, 'tools/call', { name: 'sensitive_tool', arguments: {} }));
    await new Promise((r) => setTimeout(r, 10));

    const errorResponse = transport.sentMessages.find((m) => m.id === 3);
    expect(errorResponse?.error).toBeDefined();
    expect(errorResponse!.error!.message).toContain('blocked by policy');

    const denied = events.filter((e) => e.type === 'mcp-server.tool.denied');
    expect(denied).toHaveLength(1);
  });

  it('policy engine denies resource read that firewall allows', async () => {
    const firewall = createCapabilityFirewall({
      allowedTools: new Set(),
      allowedResources: new Set(['osloop://data']),
    });

    const denyPolicyEngine: UnifiedPolicyEngine = {
      evaluate: () => ({
        outcome: 'deny',
        reasonCode: 'policy_blocked',
        message: 'Resource access blocked by policy',
        matchedRule: 'test_deny_rule',
      }) as PolicyDecision,
    };

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen,
      tsGen,
      policyEngine: denyPolicyEngine,
    });

    server.registerResource({
      uri: 'osloop://data',
      name: 'Data Resource',
      description: 'Protected data',
      mimeType: 'text/plain',
      handler: async () => ({ contents: [{ uri: 'osloop://data', mimeType: 'text/plain', text: 'protected' }] }),
    });

    server.start();

    transport.handler!(makeRequest(4, 'resources/read', { uri: 'osloop://data' }));
    await new Promise((r) => setTimeout(r, 10));

    const errorResponse = transport.sentMessages.find((m) => m.id === 4);
    expect(errorResponse?.error).toBeDefined();
    expect(errorResponse!.error!.message).toContain('blocked by policy');

    const denied = events.filter((e) => e.type === 'mcp-server.resource.denied');
    expect(denied).toHaveLength(1);
  });

  it('allowed tool executes successfully', async () => {
    const firewall = createCapabilityFirewall({
      allowedTools: new Set(['good_tool']),
      allowedResources: new Set(),
    });

    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen,
      tsGen,
    });

    server.registerTool({
      name: 'good_tool',
      description: 'Allowed and no policy engine',
      inputSchema: {},
      handler: async () => ({ content: [{ type: 'text', text: 'success' }] } as McpServerToolResult),
    });

    server.start();

    transport.handler!(makeRequest(5, 'tools/call', { name: 'good_tool', arguments: {} }));
    await new Promise((r) => setTimeout(r, 10));

    const successResponse = transport.sentMessages.find((m) => m.id === 5);
    expect(successResponse?.result).toBeDefined();
    expect(successResponse?.error).toBeUndefined();

    const called = events.filter((e) => e.type === 'mcp-server.tool.called');
    expect(called).toHaveLength(1);
    expect(called[0].payload.success).toBe(true);
  });
});
