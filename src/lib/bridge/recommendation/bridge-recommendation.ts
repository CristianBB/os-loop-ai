import type { BridgeStatus, BridgeCapabilityName } from '@/lib/bridge/contracts';

export type BridgeRecommendationLevel = 'optional' | 'recommended' | 'required';

export interface BridgeRecommendationInput {
  readonly bridgeStatus: BridgeStatus;
  readonly bridgeConnected: boolean;
  readonly bridgeCapabilities: readonly BridgeCapabilityName[];
  readonly mcpServersWithIncompatibility: readonly string[];
  readonly taskRequiresFilesystem: boolean;
  readonly taskIsLongRunning: boolean;
  readonly hasFilesystemHandlesGranted: boolean;
  readonly taskRequiresToolInstall: boolean;
  readonly taskRequiresCommandExecution: boolean;
  readonly taskRequiresLocalToolDiscovery: boolean;
  readonly taskRequiresOsDetection: boolean;
}

export interface BridgeRecommendation {
  readonly level: BridgeRecommendationLevel;
  readonly reason: string;
}

export function computeBridgeRecommendation(input: BridgeRecommendationInput): BridgeRecommendation {
  // Rule: Tool installation requires bridge with system_tools capability
  if (input.taskRequiresToolInstall && !input.bridgeConnected) {
    return {
      level: 'required',
      reason: 'Tool installation requires the OS Loop Bridge with system_tools capability.',
    };
  }
  if (input.taskRequiresToolInstall && input.bridgeConnected && !input.bridgeCapabilities.includes('system_tools')) {
    return {
      level: 'required',
      reason: 'Tool installation requires the system_tools bridge capability, which is not currently available.',
    };
  }

  // Rule: Command execution requires bridge with system_tools capability
  if (input.taskRequiresCommandExecution && !input.bridgeConnected) {
    return {
      level: 'required',
      reason: 'Command execution requires the OS Loop Bridge with system_tools capability.',
    };
  }
  if (input.taskRequiresCommandExecution && input.bridgeConnected && !input.bridgeCapabilities.includes('system_tools')) {
    return {
      level: 'required',
      reason: 'Command execution requires the system_tools bridge capability, which is not currently available.',
    };
  }

  // Rule: Local tool discovery requires bridge
  if (input.taskRequiresLocalToolDiscovery && !input.bridgeConnected) {
    return {
      level: 'required',
      reason: 'Discovering locally installed tools requires the OS Loop Bridge.',
    };
  }

  // Rule: OS detection prefers bridge but has browser fallback
  if (input.taskRequiresOsDetection && !input.bridgeConnected) {
    return {
      level: 'recommended',
      reason: 'OS detection works via browser fallback, but the bridge provides richer system information including architecture, shell, and package managers.',
    };
  }

  const hasIncompatibleMcp = input.mcpServersWithIncompatibility.length > 0;

  // Rule: Incompatible MCP servers require bridge when not connected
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

  // Rule 4: Filesystem with existing browser handles is fine
  if (input.taskRequiresFilesystem && input.hasFilesystemHandlesGranted) {
    return {
      level: 'optional',
      reason: 'Filesystem access is available via browser-granted handles.',
    };
  }

  // Rule 5: Filesystem without handles benefits from bridge
  if (input.taskRequiresFilesystem && !input.hasFilesystemHandlesGranted && !input.bridgeConnected) {
    return {
      level: 'recommended',
      reason: 'Bridge filesystem access avoids repeated browser permission prompts for file operations.',
    };
  }

  // Rule 6: Default — bridge not needed
  return {
    level: 'optional',
    reason: 'Bridge is not needed for this task.',
  };
}
