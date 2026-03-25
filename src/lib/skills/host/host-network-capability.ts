import type { SkillHostNetwork } from '@/types';
import type { SkillNetworkRule, HttpMethod } from '@/types/skill-manifest';

export interface HostNetworkDeps {
  networkRules: SkillNetworkRule[];
  fetchFn: typeof fetch;
}

function matchesUrlPattern(url: string, pattern: string): boolean {
  // Convert glob pattern to regex
  // e.g., "https://api.example.com/*" → /^https:\/\/api\.example\.com\/.*$/
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const regex = new RegExp(`^${escaped}$`);
  return regex.test(url);
}

export function createHostNetwork(deps: HostNetworkDeps): SkillHostNetwork {
  return {
    async fetch(url: string, init?: RequestInit): Promise<Response> {
      const method = ((init?.method ?? 'GET') as string).toUpperCase() as HttpMethod;

      // Check if the URL + method is allowed by any network rule
      const matchingRule = deps.networkRules.find((rule) =>
        matchesUrlPattern(url, rule.urlPattern) &&
        rule.methods.includes(method),
      );

      if (!matchingRule) {
        throw new Error(
          `Network request to "${url}" with method "${method}" is not allowed by the skill manifest. ` +
          `Declared rules: ${deps.networkRules.map((r) => `${r.methods.join('|')} ${r.urlPattern}`).join(', ') || '(none)'}`,
        );
      }

      return deps.fetchFn(url, init);
    },
  };
}
