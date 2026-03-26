import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeStatus, BridgeHealthResponse, BridgeCapabilityName } from '@/lib/bridge/contracts';

export interface BridgeGetStatusDeps {
  getBridgeStatus: () => BridgeStatus;
  getBridgeHealth: () => BridgeHealthResponse | null;
  getCapabilities: () => readonly BridgeCapabilityName[];
}

export const BRIDGE_GET_STATUS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000400' as UUIDv7,
  name: 'bridge_get_status',
  description:
    'Get the current status of the OS Loop bridge desktop companion app. Returns connection status, platform info, version, and available capabilities.',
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
      status: { type: 'string' },
      platform: { type: 'string' },
      version: { type: 'string' },
      capabilities: { type: 'array', items: { type: 'string' } },
    },
    required: ['status'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createBridgeGetStatusHandler(deps: BridgeGetStatusDeps): ToolHandler {
  return {
    manifest: BRIDGE_GET_STATUS_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const status = deps.getBridgeStatus();
      const health = deps.getBridgeHealth();
      const capabilities = deps.getCapabilities();

      return {
        status,
        platform: health?.os?.platform ?? null,
        version: health?.bridgeVersion ?? null,
        capabilities: [...capabilities],
      };
    },
  };
}
