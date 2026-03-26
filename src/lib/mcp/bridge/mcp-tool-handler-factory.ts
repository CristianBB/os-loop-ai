import type { UUIDv7, IsoDateString, McpDiscoveredTool } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { McpConnectionManager } from '../connection-manager/mcp-connection-manager';
import { mcpToolToManifest } from './mcp-tool-manifest-converter';
import { sanitizeToolArgs, summarizeToolResult } from '../audit/mcp-audit-service';

export interface McpToolHandlerFactoryDeps {
  connectionManager: McpConnectionManager;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export function createMcpToolHandler(
  deps: McpToolHandlerFactoryDeps,
  serverId: UUIDv7,
  serverName: string,
  tool: McpDiscoveredTool,
): ToolHandler {
  const manifest = mcpToolToManifest(serverId, serverName, tool, deps.idGen);

  return {
    manifest,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const startTime = Date.now();
      let success = true;
      let error: string | null = null;
      let result: unknown;

      try {
        result = await deps.connectionManager.callTool(serverId, tool.name, args);
        return result;
      } catch (err) {
        success = false;
        error = err instanceof Error ? err.message : String(err);
        throw err;
      } finally {
        const duration = Date.now() - startTime;
        deps.eventBus.emit({
          eventId: deps.idGen(),
          runId: _context.runId,
          timestamp: deps.tsGen(),
          type: 'mcp.tool.called',
          payload: {
            serverId,
            serverName,
            toolName: tool.name,
            argsSanitized: sanitizeToolArgs(args),
            resultSummary: success ? summarizeToolResult(result) : (error ?? 'Unknown error'),
            duration,
            success,
            error,
          },
        });
      }
    },
  };
}
