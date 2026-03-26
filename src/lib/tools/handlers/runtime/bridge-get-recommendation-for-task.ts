import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { BridgeStatus, BridgeCapabilityName } from '@/lib/bridge/contracts';
import { computeBridgeRecommendation } from '@/lib/bridge/recommendation/bridge-recommendation';

export interface BridgeGetRecommendationForTaskDeps {
  getBridgeStatus: () => BridgeStatus;
  getBridgeConnected: () => boolean;
  getBridgeCapabilities: () => readonly BridgeCapabilityName[];
  getMcpServersWithIncompatibility: () => readonly string[];
  getFilesystemHandleCount: () => number;
}

export const BRIDGE_GET_RECOMMENDATION_FOR_TASK_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000404' as UUIDv7,
  name: 'bridge_get_recommendation_for_task',
  description:
    'Assess whether the OS Loop bridge is needed for a specific task. Returns a recommendation level (optional, recommended, or required) and a reason explaining why.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      requiresFilesystem: {
        type: 'boolean',
        description: 'Whether the task requires filesystem access',
      },
      requiresSchedulerPersistence: {
        type: 'boolean',
        description: 'Whether the task requires persistent scheduler support beyond browser tab lifetime',
      },
      isLongRunning: {
        type: 'boolean',
        description: 'Whether the task is expected to run for an extended period',
      },
    },
    required: ['requiresFilesystem', 'requiresSchedulerPersistence', 'isLongRunning'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      level: { type: 'string', enum: ['optional', 'recommended', 'required'] },
      reason: { type: 'string' },
      bridgeStatus: { type: 'string' },
      bridgeConnected: { type: 'boolean' },
    },
    required: ['level', 'reason', 'bridgeStatus', 'bridgeConnected'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createBridgeGetRecommendationForTaskHandler(
  deps: BridgeGetRecommendationForTaskDeps,
): ToolHandler {
  return {
    manifest: BRIDGE_GET_RECOMMENDATION_FOR_TASK_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const requiresFilesystem = args.requiresFilesystem === true;
      const requiresSchedulerPersistence = args.requiresSchedulerPersistence === true;
      const isLongRunning = args.isLongRunning === true;

      const bridgeStatus = deps.getBridgeStatus();
      const bridgeConnected = deps.getBridgeConnected();
      const bridgeCapabilities = deps.getBridgeCapabilities();
      const mcpServersWithIncompatibility = deps.getMcpServersWithIncompatibility();
      const filesystemHandleCount = deps.getFilesystemHandleCount();

      const recommendation = computeBridgeRecommendation({
        bridgeStatus,
        bridgeConnected,
        bridgeCapabilities,
        mcpServersWithIncompatibility,
        taskRequiresFilesystem: requiresFilesystem,
        taskRequiresSchedulerPersistence: requiresSchedulerPersistence,
        taskIsLongRunning: isLongRunning,
        hasFilesystemHandlesGranted: filesystemHandleCount > 0,
      });

      return {
        level: recommendation.level,
        reason: recommendation.reason,
        bridgeStatus,
        bridgeConnected,
      };
    },
  };
}
