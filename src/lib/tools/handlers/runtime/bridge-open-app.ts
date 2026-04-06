import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface BridgeOpenAppDeps {
  launchBridge: () => void;
}

export const BRIDGE_OPEN_APP_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-007000000003' as UUIDv7,
  name: 'bridge_open_app',
  description:
    'Launch the OS Loop bridge desktop companion app via custom protocol.',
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
      launched: { type: 'boolean' },
    },
    required: ['launched'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createBridgeOpenAppHandler(deps: BridgeOpenAppDeps): ToolHandler {
  return {
    manifest: BRIDGE_OPEN_APP_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      try {
        deps.launchBridge();
        return { launched: true };
      } catch {
        return { launched: false };
      }
    },
  };
}
