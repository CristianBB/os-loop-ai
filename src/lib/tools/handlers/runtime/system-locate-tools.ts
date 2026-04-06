import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeSystemLocateRequest, BridgeSystemLocateResponse } from '@/lib/bridge/contracts';

export interface SystemLocateToolsDeps {
  locateSystemTools: (req: BridgeSystemLocateRequest) => Promise<BridgeSystemLocateResponse>;
  isBridgeCapable: () => boolean;
}

export const SYSTEM_LOCATE_TOOLS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-009000000003' as UUIDv7,
  name: 'system_locate_tools',
  description:
    'Locate specific tools on the host machine by name. Returns installation status, version, and path for each requested tool.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      toolNames: {
        type: 'array',
        items: { type: 'string' },
        description: 'Names of tools to locate',
      },
    },
    required: ['toolNames'],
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

export function createSystemLocateToolsHandler(deps: SystemLocateToolsDeps): ToolHandler {
  return {
    manifest: SYSTEM_LOCATE_TOOLS_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      if (!deps.isBridgeCapable()) {
        return { error: 'Bridge with system_tools capability required' };
      }
      const toolNames = args.toolNames as string[];
      const response = await deps.locateSystemTools({ toolNames });
      return { tools: [...response.tools] };
    },
  };
}
