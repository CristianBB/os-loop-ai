import type { UnifiedPolicyRule } from '../types';

export const mcpConnectRule: UnifiedPolicyRule = {
  id: 'mcp_connect',
  actions: ['mcp.connect'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.mcpClientPolicy;
    if (!policy?.newServerRequiresApproval) return null;

    if (context.serverTrusted) return null;
    if (policy.trustedServers.includes(context.targetServerName ?? '')) return null;

    return {
      outcome: 'require_user_approval',
      reasonCode: 'new_server_requires_approval',
      message: `Connecting to server "${context.targetServerName}" requires approval`,
      matchedRule: this.id,
    };
  },
};

export const mcpUnhealthyServerRule: UnifiedPolicyRule = {
  id: 'mcp_unhealthy_server',
  actions: ['mcp.call_tool', 'mcp.connect'],
  evaluate(_action, context) {
    if (context.serverHealthy === false) {
      return {
        outcome: 'deny',
        reasonCode: 'server_unhealthy',
        message: `Server "${context.targetServerName}" is unhealthy — call denied`,
        matchedRule: this.id,
      };
    }
    return null;
  },
};

export const mcpHighRiskToolRule: UnifiedPolicyRule = {
  id: 'mcp_high_risk_tool',
  actions: ['mcp.call_tool'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.mcpClientPolicy;
    if (!policy || policy.highRiskToolPatterns.length === 0) return null;

    const toolName = context.targetToolName ?? '';
    const isHighRisk = policy.highRiskToolPatterns.some((pattern) => toolName.startsWith(pattern));

    if (isHighRisk) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'high_risk_tool',
        message: `Tool "${toolName}" matches a high-risk pattern and requires approval`,
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const mcpAgentRequestedServerRule: UnifiedPolicyRule = {
  id: 'mcp_agent_requested_server',
  actions: ['mcp.request_add_server'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.mcpClientPolicy;
    if (!policy?.agentRequestedServerAlwaysRequiresApproval) return null;

    if (context.userInitiated) return null;

    return {
      outcome: 'require_user_approval',
      reasonCode: 'agent_requested_server',
      message: 'Agent-requested MCP server addition requires approval',
      matchedRule: this.id,
    };
  },
};

export const mcpSkillAllowlistRule: UnifiedPolicyRule = {
  id: 'mcp_skill_allowlist',
  actions: ['mcp.call_tool'],
  evaluate(_action, context, config) {
    if (!context.skillId || !context.targetServerName) return null;

    const skillOverride = config.skillOverrides[context.skillId];
    if (!skillOverride?.mcpServersAllowed) return null;

    if (!skillOverride.mcpServersAllowed.includes(context.targetServerName)) {
      return {
        outcome: 'deny',
        reasonCode: 'skill_server_not_allowed',
        message: `Skill ${context.skillId} is not allowed to access server "${context.targetServerName}"`,
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const MCP_CLIENT_RULES: UnifiedPolicyRule[] = [
  mcpUnhealthyServerRule,
  mcpSkillAllowlistRule,
  mcpConnectRule,
  mcpHighRiskToolRule,
  mcpAgentRequestedServerRule,
];
