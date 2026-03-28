import type { BridgePlatform, BridgeActivationState } from '@/lib/bridge/contracts/protocol';
import type { BridgeRequirement } from '@/types/skill-manifest';

export interface SkillPlatformDeps {
  getBridgeActivationState: () => BridgeActivationState;
  getBridgePlatform: () => BridgePlatform | null;
  getBrowserPlatform: () => BridgePlatform | null;
  getBridgeCapabilities: () => readonly string[];
}

export function parseBrowserPlatform(userAgent: string, platform: string): BridgePlatform | null {
  const ua = userAgent.toLowerCase();
  const plat = platform.toLowerCase();
  if (ua.includes('mac') || plat.includes('mac')) return 'macos';
  if (ua.includes('win') || plat.includes('win')) return 'windows';
  if (ua.includes('linux') || plat.includes('linux')) return 'linux';
  return null;
}

function isBridgeConnected(state: BridgeActivationState): boolean {
  return state === 'connected';
}

export function resolveCurrentPlatform(deps: SkillPlatformDeps): BridgePlatform | null {
  if (isBridgeConnected(deps.getBridgeActivationState())) {
    const bridgePlatform = deps.getBridgePlatform();
    if (bridgePlatform) return bridgePlatform;
  }
  return deps.getBrowserPlatform();
}

export function checkPlatformCompatibility(
  deps: SkillPlatformDeps,
  supportedPlatforms?: BridgePlatform[],
): { compatible: boolean; currentPlatform: BridgePlatform | null; issue: string | null } {
  if (!supportedPlatforms || supportedPlatforms.length === 0) {
    return { compatible: true, currentPlatform: resolveCurrentPlatform(deps), issue: null };
  }

  const currentPlatform = resolveCurrentPlatform(deps);

  if (currentPlatform === null) {
    return { compatible: true, currentPlatform: null, issue: null };
  }

  if (supportedPlatforms.includes(currentPlatform)) {
    return { compatible: true, currentPlatform, issue: null };
  }

  return {
    compatible: false,
    currentPlatform,
    issue: `This skill supports ${supportedPlatforms.join(', ')} but the current platform is ${currentPlatform}`,
  };
}

export function checkBridgeRequirement(
  deps: SkillPlatformDeps,
  bridgeRequirement?: BridgeRequirement,
): { status: 'met' | 'warning' | 'blocked'; issue: string | null } {
  if (!bridgeRequirement || bridgeRequirement === 'never') {
    return { status: 'met', issue: null };
  }

  const connected = isBridgeConnected(deps.getBridgeActivationState());

  if (bridgeRequirement === 'optional') {
    if (connected) return { status: 'met', issue: null };
    return {
      status: 'warning',
      issue: 'This skill has optional bridge features. Connect the OS Loop Bridge for full functionality.',
    };
  }

  // bridgeRequirement === 'required'
  if (connected) return { status: 'met', issue: null };
  return {
    status: 'blocked',
    issue: 'This skill requires the OS Loop Bridge. Connect the bridge to use this skill.',
  };
}
