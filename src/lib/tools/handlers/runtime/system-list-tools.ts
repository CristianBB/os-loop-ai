import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeSystemToolListResponse } from '@/lib/bridge/contracts';

export interface SystemListToolsDeps {
  listSystemTools: () => Promise<BridgeSystemToolListResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_LIST_TOOLS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000501' as UUIDv7,
  name: 'system_list_tools',
  description:
    'List system tools discovered on the host machine via the OS Loop Bridge. Returns tool names, versions, paths, and installation status.',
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
      tools: { type: 'array' },
      error: { type: 'string' },
    },
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createSystemListToolsHandler(deps: SystemListToolsDeps): ToolHandler {
  return {
    manifest: SYSTEM_LIST_TOOLS_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }
      const response = await deps.listSystemTools();
      return { tools: [...response.tools] };
    },
  };
}
