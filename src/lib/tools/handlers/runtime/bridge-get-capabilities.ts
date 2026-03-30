import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeCapabilityName } from '@/lib/bridge/contracts';

export interface BridgeGetCapabilitiesDeps {
  getCapabilities: () => readonly BridgeCapabilityName[];
}

export const BRIDGE_GET_CAPABILITIES_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000401' as UUIDv7,
  name: 'bridge_get_capabilities',
  description:
    'List the capabilities currently available through the OS Loop bridge companion app.',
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
      capabilities: { type: 'array', items: { type: 'string' } },
    },
    required: ['capabilities'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createBridgeGetCapabilitiesHandler(deps: BridgeGetCapabilitiesDeps): ToolHandler {
  return {
    manifest: BRIDGE_GET_CAPABILITIES_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      return { capabilities: [...deps.getCapabilities()] };
    },
  };
}
