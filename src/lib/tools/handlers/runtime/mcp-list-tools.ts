import type { ToolManifest, UUIDv7, McpServerConnectionStatus } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import { mcpToolName } from '@/lib/mcp/bridge/mcp-tool-manifest-converter';

export interface McpServerInfo {
  serverId: string;
  name: string;
  status: McpServerConnectionStatus;
}

export interface McpToolInfo {
  name: string;
  description: string;
  registeredAs: string;
}

export interface McpListToolsDeps {
  listConnectedServers: () => McpServerInfo[];
  listToolsForServer: (serverId: string) => McpToolInfo[];
}

export const MCP_LIST_TOOLS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000300' as UUIDv7,
  name: 'mcp_list_tools',
  description:
    'List all available MCP servers and their tools. Use this to discover what external tools are available via MCP connections.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      serverId: {
        type: 'string',
        description: 'Optional: filter by server ID to see only that server\'s tools',
      },
    },
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      servers: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            serverId: { type: 'string' },
            name: { type: 'string' },
            status: { type: 'string' },
            tools: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  description: { type: 'string' },
                  registeredAs: { type: 'string' },
                },
                required: ['name', 'description', 'registeredAs'],
              },
            },
          },
          required: ['serverId', 'name', 'status', 'tools'],
        },
      },
    },
    required: ['servers'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMcpListToolsHandler(deps: McpListToolsDeps): ToolHandler {
  return {
    manifest: MCP_LIST_TOOLS_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const filterServerId = args.serverId as string | undefined;

      let servers = deps.listConnectedServers();
      if (filterServerId) {
        servers = servers.filter(s => s.serverId === filterServerId);
      }

      return {
        servers: servers.map(server => ({
          serverId: server.serverId,
          name: server.name,
          status: server.status,
          tools: deps.listToolsForServer(server.serverId),
        })),
      };
    },
  };
}
