import type { NetworkRequirement } from '@/types';

export interface NetworkPolicyCheckResult {
  allowed: boolean;
  reason: string;
}

function matchesUrlPattern(url: URL, pattern: string): boolean {
  let patternStr: string;
  try {
    // Remove trailing /* for domain-level matching
    patternStr = pattern.replace(/\/\*$/, '');

    // Parse the pattern to extract protocol and host
    const protocolEnd = patternStr.indexOf('://');
    if (protocolEnd === -1) return false;

    const patternProtocol = patternStr.slice(0, protocolEnd + 3);
    const patternHost = patternStr.slice(protocolEnd + 3).split('/')[0];

    // Protocol must match
    if (url.protocol !== patternProtocol.replace('://', ':')) return false;

    // Check host matching
    if (patternHost.startsWith('*.')) {
      const baseDomain = patternHost.slice(2);
      if (url.hostname !== baseDomain && !url.hostname.endsWith('.' + baseDomain)) {
        return false;
      }
    } else {
      if (url.hostname !== patternHost) return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function checkNetworkPolicy(
  url: string,
  method: string,
  networkRequirements: NetworkRequirement[],
): NetworkPolicyCheckResult {
  if (networkRequirements.length === 0) {
    return { allowed: false, reason: 'No network requirements defined; all requests denied by default' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return { allowed: false, reason: `Invalid URL: ${url}` };
  }

  const upperMethod = method.toUpperCase();

  for (const req of networkRequirements) {
    const methodAllowed = req.methods.some((m) => m.toUpperCase() === upperMethod);
    if (!methodAllowed) continue;

    if (matchesUrlPattern(parsedUrl, req.urlPattern)) {
      return { allowed: true, reason: '' };
    }
  }

  return {
    allowed: false,
    reason: `URL "${parsedUrl.hostname}" does not match any allowed network pattern for method ${upperMethod}`,
  };
}
