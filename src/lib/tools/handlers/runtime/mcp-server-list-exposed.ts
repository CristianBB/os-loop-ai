import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { McpServerExposureConfigRepository } from '@/lib/db/repositories/interfaces';

export interface McpServerListExposedDeps {
  exposureConfigRepo: McpServerExposureConfigRepository;
}

export const MCP_SERVER_LIST_EXPOSED_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000406' as UUIDv7,
  name: 'mcp_server_list_exposed',
  description:
    'List the tools and resources that the local MCP server currently exposes to external clients.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      configured: { type: 'boolean' },
      allowedToolNames: { type: 'array', items: { type: 'string' } },
      allowedResourceUris: { type: 'array', items: { type: 'string' } },
    },
    required: ['configured'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMcpServerListExposedHandler(
  deps: McpServerListExposedDeps,
): ToolHandler {
  return {
    manifest: MCP_SERVER_LIST_EXPOSED_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const config = await deps.exposureConfigRepo.getActive();
      if (!config) {
        return {
          configured: false,
          allowedToolNames: [],
          allowedResourceUris: [],
        };
      }
      return {
        configured: true,
        allowedToolNames: config.allowedToolNames,
        allowedResourceUris: config.allowedResourceUris,
      };
    },
  };
}
