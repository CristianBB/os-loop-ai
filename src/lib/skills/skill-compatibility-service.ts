import type { SkillManifest } from '@/types';
import type { ToolRegistry } from '@/lib/tools/tool-registry';

export interface SkillCompatibilityDeps {
  toolRegistry: ToolRegistry;
}

const KNOWN_CAPABILITIES: Record<string, () => boolean> = {
  'web-crypto': () => typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle !== 'undefined',
  'indexeddb': () => typeof globalThis.indexedDB !== 'undefined',
  'web-workers': () => typeof globalThis.Worker !== 'undefined',
  'local-storage': () => typeof globalThis.localStorage !== 'undefined',
  'fetch': () => typeof globalThis.fetch !== 'undefined',
};

export function checkSkillCompatibility(
  deps: SkillCompatibilityDeps,
  manifest: SkillManifest,
  requiredTools: string[],
): { compatible: boolean; issues: string[] } {
  const issues: string[] = [];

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
    } else {
      issues.push(`Unknown compatibility requirement "${req}" cannot be verified`);
    }
  }

  return {
    compatible: issues.length === 0,
    issues,
  };
}
