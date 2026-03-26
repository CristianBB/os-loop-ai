import type { ToolManifest, UUIDv7, IsoDateString } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface McpRequestAddServerDeps {
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export const MCP_REQUEST_ADD_SERVER_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000400' as UUIDv7,
  name: 'mcp_request_add_server',
  description:
    'Request adding a new MCP server connection. This proposes the server to the user for approval — it does not silently add it. Use this when you detect a missing capability that could be provided by an MCP server.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Display name for the server',
      },
      url: {
        type: 'string',
        description: 'Server endpoint URL',
      },
      transportType: {
        type: 'string',
        enum: ['streamable-http', 'sse'],
        description: 'MCP transport type',
      },
      reason: {
        type: 'string',
        description: 'Why this server is needed',
      },
    },
    required: ['name', 'url', 'transportType', 'reason'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      requested: { type: 'boolean' },
      message: { type: 'string' },
    },
    required: ['requested', 'message'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMcpRequestAddServerHandler(deps: McpRequestAddServerDeps): ToolHandler {
  return {
    manifest: MCP_REQUEST_ADD_SERVER_MANIFEST,
    async execute(args: Record<string, unknown>, context: ToolExecutionContext): Promise<unknown> {
      const name = args.name as string;
      const url = args.url as string;
      const transportType = args.transportType as string;
      const reason = args.reason as string;

      deps.eventBus.emit({
        eventId: deps.idGen(),
        runId: context.runId,
        timestamp: deps.tsGen(),
        type: 'mcp.server_addition_requested',
        payload: {
          proposedName: name,
          proposedUrl: url,
          proposedTransportType: transportType,
          reason,
        },
      });

      return {
        requested: true,
        message: 'Server addition proposed to user for approval',
      };
    },
  };
}
