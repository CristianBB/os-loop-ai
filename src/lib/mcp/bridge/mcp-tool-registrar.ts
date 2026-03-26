import type { UUIDv7, IsoDateString } from '@/types';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { McpConnectionManager } from '../connection-manager/mcp-connection-manager';
import { createMcpToolHandler } from './mcp-tool-handler-factory';

export interface McpToolRegistrarDeps {
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export function registerMcpTools(
  toolRegistry: ToolRegistry,
  connectionManager: McpConnectionManager,
  deps: McpToolRegistrarDeps,
): void {
  const allCapabilities = connectionManager.getAllConnectedCapabilities();

  for (const [serverId, { serverName, capabilities }] of allCapabilities.entries()) {
    for (const tool of capabilities.tools) {
      const handler = createMcpToolHandler(
        {
          connectionManager,
          eventBus: deps.eventBus,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        },
        serverId,
        serverName,
        tool,
      );
      toolRegistry.register(handler);
    }
  }
}
