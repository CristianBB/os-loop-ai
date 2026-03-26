import type {
  LocalMcpServer,
  LocalMcpServerDeps,
  McpServerToolDefinition,
  McpServerResourceDefinition,
  McpJsonRpcRequest,
  McpJsonRpcResponse,
} from './mcp-server-types';
import type { RuntimeEventType, RuntimeEventPayloadMap } from '@/types';
import { sanitizeToolArgs, summarizeToolResult } from '@/lib/mcp/audit/mcp-audit-service';

export function createLocalMcpServer(deps: LocalMcpServerDeps): LocalMcpServer {
  const { transport, firewall, eventBus, idGen, tsGen } = deps;

  const tools = new Map<string, McpServerToolDefinition>();
  const resources = new Map<string, McpServerResourceDefinition>();

  function emitEvent<T extends RuntimeEventType>(type: T, payload: RuntimeEventPayloadMap[T]): void {
    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type,
      payload,
    } as never);
  }

  function sendResponse(id: string | number, result: unknown): void {
    transport.send({ jsonrpc: '2.0', id, result });
  }

  function sendError(id: string | number, code: number, message: string): void {
    transport.send({ jsonrpc: '2.0', id, error: { code, message } });
  }

  function handleInitialize(request: McpJsonRpcRequest): void {
    sendResponse(request.id, {
      protocolVersion: '2024-11-05',
      capabilities: {
        tools: {},
        resources: {},
      },
      serverInfo: {
        name: 'osloop',
        version: '1.0.0',
      },
    });
  }

  function handleToolsList(request: McpJsonRpcRequest): void {
    const allowedTools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> = [];

    for (const tool of tools.values()) {
      const decision = firewall.checkToolAccess(tool.name);
      if (decision.allowed) {
        allowedTools.push({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        });
      }
    }

    sendResponse(request.id, { tools: allowedTools });
  }

  async function handleToolsCall(request: McpJsonRpcRequest): Promise<void> {
    const params = request.params ?? {};
    const toolName = params.name as string;
    const toolArgs = (params.arguments as Record<string, unknown>) ?? {};

    const tool = tools.get(toolName);
    if (!tool) {
      sendError(request.id, -32602, `Tool "${toolName}" not found`);
      return;
    }

    const decision = firewall.checkToolAccess(toolName);
    if (!decision.allowed) {
      emitEvent('mcp-server.tool.denied', { toolName, reason: decision.reason });
      sendError(request.id, -32600, decision.reason);
      return;
    }

    if (deps.policyEngine) {
      const sensitivePatterns = /vault|credential|secret|password|token/i;
      const sensitivityLevel = sensitivePatterns.test(toolName) ? 'sensitive' : 'normal';
      const policyDecision = deps.policyEngine.evaluate('mcp_server.handle_request', {
        targetToolName: toolName,
        sensitivityLevel,
        userInitiated: false,
      });
      if (policyDecision.outcome === 'deny') {
        emitEvent('mcp-server.tool.denied', { toolName, reason: policyDecision.message });
        sendError(request.id, -32600, policyDecision.message);
        return;
      }
    }

    const start = performance.now();
    try {
      const result = await tool.handler(toolArgs);
      const duration = performance.now() - start;

      emitEvent('mcp-server.tool.called', {
        toolName,
        argsSanitized: sanitizeToolArgs(toolArgs),
        resultSummary: summarizeToolResult(result),
        duration,
        success: !result.isError,
        error: null,
      });

      sendResponse(request.id, result);
    } catch (err) {
      const duration = performance.now() - start;
      const errorMsg = err instanceof Error ? err.message : String(err);

      emitEvent('mcp-server.tool.called', {
        toolName,
        argsSanitized: sanitizeToolArgs(toolArgs),
        resultSummary: '',
        duration,
        success: false,
        error: errorMsg,
      });

      sendError(request.id, -32603, errorMsg);
    }
  }

  function handleResourcesList(request: McpJsonRpcRequest): void {
    const allowedResources: Array<{ uri: string; name: string; description: string; mimeType: string }> = [];

    for (const resource of resources.values()) {
      const decision = firewall.checkResourceAccess(resource.uri);
      if (decision.allowed) {
        allowedResources.push({
          uri: resource.uri,
          name: resource.name,
          description: resource.description,
          mimeType: resource.mimeType,
        });
      }
    }

    sendResponse(request.id, { resources: allowedResources });
  }

  async function handleResourcesRead(request: McpJsonRpcRequest): Promise<void> {
    const params = request.params ?? {};
    const uri = params.uri as string;

    const resource = resources.get(uri);
    if (!resource) {
      sendError(request.id, -32602, `Resource "${uri}" not found`);
      return;
    }

    const decision = firewall.checkResourceAccess(uri);
    if (!decision.allowed) {
      emitEvent('mcp-server.resource.denied', { uri, reason: decision.reason });
      sendError(request.id, -32600, decision.reason);
      return;
    }

    if (deps.policyEngine) {
      const policyDecision = deps.policyEngine.evaluate('mcp_server.handle_request', {
        targetResourceUri: uri,
        userInitiated: false,
      });
      if (policyDecision.outcome === 'deny') {
        emitEvent('mcp-server.resource.denied', { uri, reason: policyDecision.message });
        sendError(request.id, -32600, policyDecision.message);
        return;
      }
    }

    try {
      const result = await resource.handler();
      emitEvent('mcp-server.resource.read', { uri });
      sendResponse(request.id, result);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      sendError(request.id, -32603, errorMsg);
    }
  }

  function handleRequest(request: McpJsonRpcRequest): void {
    switch (request.method) {
      case 'initialize':
        handleInitialize(request);
        break;
      case 'tools/list':
        handleToolsList(request);
        break;
      case 'tools/call':
        void handleToolsCall(request);
        break;
      case 'resources/list':
        handleResourcesList(request);
        break;
      case 'resources/read':
        void handleResourcesRead(request);
        break;
      default:
        sendError(request.id, -32601, `Method "${request.method}" not found`);
        break;
    }
  }

  return {
    start() {
      transport.onMessage(handleRequest);
      emitEvent('mcp-server.started', {});
    },

    stop() {
      transport.close();
      emitEvent('mcp-server.stopped', {});
    },

    registerTool(tool: McpServerToolDefinition) {
      tools.set(tool.name, tool);
    },

    registerResource(resource: McpServerResourceDefinition) {
      resources.set(resource.uri, resource);
    },
  };
}
