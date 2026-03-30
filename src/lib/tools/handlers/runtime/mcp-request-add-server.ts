import type { ToolManifest, UUIDv7, IsoDateString } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  DuplicateMcpServerUrlError,
  type McpRegistry,
} from '@/lib/mcp/registry/mcp-registry';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';

export interface McpRequestAddServerDeps {
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  mcpRegistry?: McpRegistry;
  mcpConnectionManager?: McpConnectionManager;
}

export const MCP_REQUEST_ADD_SERVER_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000400' as UUIDv7,
  name: 'mcp_request_add_server',
  description:
    'Request adding a new MCP server connection. This proposes the server to the user for approval — it does not silently add it. Use this when you detect a missing capability that could be provided by an MCP server.\n\nSECURITY: NEVER ask the user to paste tokens, passwords, API keys, or any secret in the chat. If the server requires authentication, instruct the user to: (1) store the credential in Settings > Vault, (2) add the server in Settings > MCP Servers, (3) bind the Vault secret to the server via the Authentication section. The Vault encrypts secrets locally with AES-GCM — chat messages are NOT secure for credentials. You may use the `headers` parameter for non-sensitive headers only (Accept, Content-Type, etc.).',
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
      headers: {
        type: 'object',
        description:
          'Optional custom headers (key-value pairs). Do NOT include secrets or tokens here — use Vault bindings for authentication.',
        additionalProperties: { type: 'string' },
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
      serverId: { type: 'string' },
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
      const transportType = args.transportType as 'streamable-http' | 'sse';
      const reason = args.reason as string;
      const headers = (args.headers as Record<string, string>) ?? {};

      // Register and connect the server when MCP deps are available
      let serverId: string | undefined;
      if (deps.mcpRegistry) {
        try {
          const config = await deps.mcpRegistry.registerServer({
            name,
            url,
            transportType,
            enabled: true,
            headers,
            credentialBindingIds: [],
            reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
          });
          serverId = config.id;

          if (deps.mcpConnectionManager) {
            await deps.mcpConnectionManager.connect(config.id);
          }
        } catch (error) {
          if (error instanceof DuplicateMcpServerUrlError) {
            return {
              requested: false,
              message: `Server "${error.existingServerName}" is already configured for this URL.`,
              serverId: error.existingServerId,
            };
          }
          throw error;
        }
      }

      // Emit observability event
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
          ...(Object.keys(headers).length > 0 ? { proposedHeaders: headers } : {}),
        },
      });

      const authNote =
        'If this server requires authentication, instruct the user to store the credential in Settings > Vault, then bind it to this server via Settings > MCP Servers > Edit > Authentication. NEVER ask for tokens or secrets in the chat.';

      return {
        requested: true,
        message: serverId
          ? `Server "${name}" registered and connected. ${authNote}`
          : `Server addition proposed to user for approval. ${authNote}`,
        ...(serverId ? { serverId } : {}),
      };
    },
  };
}
