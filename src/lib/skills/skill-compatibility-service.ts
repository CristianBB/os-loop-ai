import type { SkillManifest } from '@/types';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillPlatformDeps } from './skill-platform-service';
import { checkPlatformCompatibility, checkBridgeRequirement } from './skill-platform-service';

export interface SkillCompatibilityDeps {
  toolRegistry: ToolRegistry;
  platformDeps?: SkillPlatformDeps;
}

export interface SkillCompatibilityResult {
  compatible: boolean;
  issues: string[];
  warnings: string[];
}

const KNOWN_CAPABILITIES: Record<string, () => boolean> = {
  'web-crypto': () => typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle !== 'undefined',
  'indexeddb': () => typeof globalThis.indexedDB !== 'undefined',
  'web-workers': () => typeof globalThis.Worker !== 'undefined',
  'local-storage': () => typeof globalThis.localStorage !== 'undefined',
  'fetch': () => typeof globalThis.fetch !== 'undefined',
};

const BRIDGE_CAPABILITY_REQUIREMENTS = new Set([
  'system_tools', 'system_info', 'filesystem', 'mcp_proxy',
  'awake', 'tool_install_recipes', 'command_permissions',
  'health', 'version', 'tray_mode',
]);

export function checkSkillCompatibility(
  deps: SkillCompatibilityDeps,
  manifest: SkillManifest,
  requiredTools: string[],
): SkillCompatibilityResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  for (const toolId of requiredTools) {
    const resolved = deps.toolRegistry.resolve(toolId);
    if (!resolved) {
      issues.push(`Required tool "${toolId}" is not available`);
    }
  }

  for (const req of manifest.compatibilityRequirements) {
    const check = KNOWN_CAPABILITIES[req];
    if (check) {
      if (!check()) {
        issues.push(`Compatibility requirement "${req}" is not met in the current environment`);
      }
    } else if (BRIDGE_CAPABILITY_REQUIREMENTS.has(req)) {
      if (deps.platformDeps) {
        const bridgeConnected = deps.platformDeps.getBridgeActivationState() === 'connected';
        if (!bridgeConnected) {
          issues.push(`Requires bridge capability "${req}" but the OS Loop Bridge is not connected`);
        } else {
          const capabilities = deps.platformDeps.getBridgeCapabilities();
          if (!capabilities.includes(req)) {
            issues.push(`Bridge is connected but does not support capability "${req}"`);
          }
        }
      } else {
        issues.push(`Requires bridge capability "${req}" but platform information is not available`);
      }
    } else {
      issues.push(`Unknown compatibility requirement "${req}" cannot be verified`);
    }
  }

  if (deps.platformDeps) {
    const platformResult = checkPlatformCompatibility(deps.platformDeps, manifest.supportedPlatforms);
    if (!platformResult.compatible && platformResult.issue) {
      issues.push(platformResult.issue);
    }

    const bridgeResult = checkBridgeRequirement(deps.platformDeps, manifest.bridgeRequirement);
    if (bridgeResult.status === 'blocked' && bridgeResult.issue) {
      issues.push(bridgeResult.issue);
    } else if (bridgeResult.status === 'warning' && bridgeResult.issue) {
      warnings.push(bridgeResult.issue);
    }
  }

  return {
    compatible: issues.length === 0,
    issues,
    warnings,
  };
}
