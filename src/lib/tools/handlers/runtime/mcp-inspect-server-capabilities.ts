import type {
  ToolManifest,
  UUIDv7,
  McpServerCapabilities,
  McpServerConnectionStatus,
} from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface McpInspectServerCapabilitiesDeps {
  getServerStatus: (serverId: string) => McpServerConnectionStatus;
  getServerCapabilities: (serverId: string) => McpServerCapabilities | null;
  getServerName: (serverId: string) => string | undefined;
}

export const MCP_INSPECT_SERVER_CAPABILITIES_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-006000000003' as UUIDv7,
  name: 'mcp_inspect_server_capabilities',
  description:
    'Inspect a connected MCP server to see its tools, resources, and prompts in detail.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      serverId: {
        type: 'string',
        description: 'The ID of the MCP server to inspect',
      },
    },
    required: ['serverId'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      found: { type: 'boolean' },
      serverId: { type: 'string' },
      serverName: { type: 'string' },
      status: { type: 'string' },
      tools: { type: 'array' },
      resources: { type: 'array' },
      prompts: { type: 'array' },
      error: { type: 'string' },
    },
    required: ['found'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMcpInspectServerCapabilitiesHandler(
  deps: McpInspectServerCapabilitiesDeps,
): ToolHandler {
  return {
    manifest: MCP_INSPECT_SERVER_CAPABILITIES_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const serverId = args.serverId as string;
      const name = deps.getServerName(serverId);

      if (!name) {
        return { found: false, error: `Server not found: ${serverId}` };
      }

      const status = deps.getServerStatus(serverId);
      const caps = deps.getServerCapabilities(serverId);

      if (!caps) {
        return {
          found: true,
          serverId,
          serverName: name,
          status,
          tools: [],
          resources: [],
          prompts: [],
          error: status !== 'connected' ? 'Server is not connected' : undefined,
        };
      }

      return {
        found: true,
        serverId,
        serverName: name,
        status,
        tools: caps.tools.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
        resources: caps.resources.map((r) => ({
          uri: r.uri,
          name: r.name,
          mimeType: r.mimeType,
        })),
        prompts: caps.prompts.map((p) => ({
          name: p.name,
          description: p.description,
        })),
      };
    },
  };
}
