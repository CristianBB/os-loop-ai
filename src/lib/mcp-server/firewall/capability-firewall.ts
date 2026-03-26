import type {
  CapabilityFirewall,
  CapabilityFirewallDeps,
  FirewallDecision,
  FirewallRule,
} from '../core/mcp-server-types';

const SENSITIVE_RESOURCE_PREFIXES = ['vault://', 'credentials://', 'filesystem://'];

const externalMcpBlockRule: FirewallRule = {
  evaluate(request) {
    if (request.name.startsWith('mcp_')) {
      return {
        allowed: false,
        reason: `Blocked: "${request.name}" refers to an external MCP server tool — external MCP chaining is not permitted`,
      };
    }
    return null;
  },
};

const sensitiveUriBlockRule: FirewallRule = {
  evaluate(request) {
    if (request.type !== 'resource') return null;

    for (const prefix of SENSITIVE_RESOURCE_PREFIXES) {
      if (request.name.startsWith(prefix)) {
        return {
          allowed: false,
          reason: `Blocked: "${request.name}" is a sensitive resource URI`,
        };
      }
    }
    return null;
  },
};

const BUILT_IN_RULES: FirewallRule[] = [externalMcpBlockRule, sensitiveUriBlockRule];

export function createCapabilityFirewall(deps: CapabilityFirewallDeps): CapabilityFirewall {
  const { allowedTools, allowedResources, customRules = [] } = deps;

  function evaluateRules(type: 'tool' | 'resource', name: string): FirewallDecision | null {
    const allRules = [...customRules, ...BUILT_IN_RULES];

    for (const rule of allRules) {
      const result = rule.evaluate({ type, name });
      if (result !== null) return result;
    }

    return null;
  }

  return {
    checkToolAccess(toolName: string): FirewallDecision {
      const ruleResult = evaluateRules('tool', toolName);
      if (ruleResult !== null) return ruleResult;

      if (allowedTools.has(toolName)) {
        return { allowed: true, reason: '' };
      }

      return { allowed: false, reason: `Tool "${toolName}" is not in allowlist` };
    },

    checkResourceAccess(uri: string): FirewallDecision {
      const ruleResult = evaluateRules('resource', uri);
      if (ruleResult !== null) return ruleResult;

      if (allowedResources.has(uri)) {
        return { allowed: true, reason: '' };
      }

      return { allowed: false, reason: `Resource "${uri}" is not in allowlist` };
    },
  };
}
