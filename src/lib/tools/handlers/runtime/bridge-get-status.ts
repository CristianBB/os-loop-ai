import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type {
  BridgeStatus,
  BridgeHealthResponse,
  BridgeCapabilityName,
  BridgeActivationState,
} from '@/lib/bridge/contracts';

export interface BridgeGetStatusDeps {
  getBridgeStatus: () => BridgeStatus;
  getBridgeHealth: () => BridgeHealthResponse | null;
  getCapabilities: () => readonly BridgeCapabilityName[];
  getActivationState: () => BridgeActivationState;
  getConfiguredPort: () => number;
  getRuntimePort: () => number | null;
  getBridgeConfiguredByUser: () => boolean;
  getAutoReconnectEnabled: () => boolean;
}

export const BRIDGE_GET_STATUS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000400' as UUIDv7,
  name: 'bridge_get_status',
  description:
    'Get the current status of the OS Loop bridge desktop companion app. Returns runtime connection state, configured reconnect state, platform info, version, and available capabilities.',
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
      activationState: { type: 'string' },
      configuredPort: { type: 'number' },
      runtimePort: { type: ['number', 'null'] },
      bridgeConfiguredByUser: { type: 'boolean' },
      autoReconnectEnabled: { type: 'boolean' },
      willAutoReconnect: { type: 'boolean' },
      platform: { type: ['string', 'null'] },
      version: { type: ['string', 'null'] },
      capabilities: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'status',
      'activationState',
      'configuredPort',
      'runtimePort',
      'bridgeConfiguredByUser',
      'autoReconnectEnabled',
      'willAutoReconnect',
      'capabilities',
    ],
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
      const activationState = deps.getActivationState();
      const configuredPort = deps.getConfiguredPort();
      const runtimePort = deps.getRuntimePort();
      const bridgeConfiguredByUser = deps.getBridgeConfiguredByUser();
      const autoReconnectEnabled = deps.getAutoReconnectEnabled();
      const willAutoReconnect =
        bridgeConfiguredByUser
        && autoReconnectEnabled
        && activationState !== 'connected'
        && activationState !== 'manually_disconnected';

      return {
        status,
        activationState,
        configuredPort,
        runtimePort,
        bridgeConfiguredByUser,
        autoReconnectEnabled,
        willAutoReconnect,
        platform: health?.os?.platform ?? null,
        version: health?.bridgeVersion ?? null,
        capabilities: [...capabilities],
      };
    },
  };
}
