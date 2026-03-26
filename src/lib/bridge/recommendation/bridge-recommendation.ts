import type { BridgeStatus, BridgeCapabilityName } from '@/lib/bridge/contracts';

export type BridgeRecommendationLevel = 'optional' | 'recommended' | 'required';

export interface BridgeRecommendationInput {
  readonly bridgeStatus: BridgeStatus;
  readonly bridgeConnected: boolean;
  readonly bridgeCapabilities: readonly BridgeCapabilityName[];
  readonly mcpServersWithIncompatibility: readonly string[];
  readonly taskRequiresFilesystem: boolean;
  readonly taskRequiresSchedulerPersistence: boolean;
  readonly taskIsLongRunning: boolean;
  readonly hasFilesystemHandlesGranted: boolean;
}

export interface BridgeRecommendation {
  readonly level: BridgeRecommendationLevel;
  readonly reason: string;
}

export function computeBridgeRecommendation(input: BridgeRecommendationInput): BridgeRecommendation {
  const hasIncompatibleMcp = input.mcpServersWithIncompatibility.length > 0;

  // Rule 1: Incompatible MCP servers require bridge when not connected
  if (hasIncompatibleMcp && !input.bridgeConnected) {
    const serverList = input.mcpServersWithIncompatibility.join(', ');
    return {
      level: 'required',
      reason: `MCP server(s) ${serverList} are browser-incompatible and require the bridge to proxy connections.`,
    };
  }

  // Rule 2: Incompatible MCP servers already handled by connected bridge
  if (hasIncompatibleMcp && input.bridgeConnected) {
    return {
      level: 'optional',
      reason: 'Bridge is already handling incompatible MCP server connections.',
    };
  }

  // Rule 3: Long-running tasks benefit from bridge awake mode
  if (input.taskIsLongRunning && !input.bridgeConnected) {
    return {
      level: 'recommended',
      reason: 'Bridge awake mode prevents device sleep during long-running tasks, improving robustness.',
    };
  }

  // Rule 4: Scheduler tasks benefit from bridge persistence
  if (input.taskRequiresSchedulerPersistence && !input.bridgeConnected) {
    return {
      level: 'recommended',
      reason: 'Bridge scheduler provides stronger local persistence for scheduled tasks beyond browser tab lifetime.',
    };
  }

  // Rule 5: Filesystem with existing browser handles is fine
  if (input.taskRequiresFilesystem && input.hasFilesystemHandlesGranted) {
    return {
      level: 'optional',
      reason: 'Filesystem access is available via browser-granted handles.',
    };
  }

  // Rule 6: Filesystem without handles benefits from bridge
  if (input.taskRequiresFilesystem && !input.hasFilesystemHandlesGranted && !input.bridgeConnected) {
    return {
      level: 'recommended',
      reason: 'Bridge filesystem access avoids repeated browser permission prompts for file operations.',
    };
  }

  // Rule 7: Default — bridge not needed
  return {
    level: 'optional',
    reason: 'Bridge is not needed for this task.',
  };
}
