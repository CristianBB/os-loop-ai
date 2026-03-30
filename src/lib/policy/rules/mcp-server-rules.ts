import type { UnifiedPolicyRule } from '../types';

export const mcpServerSensitiveStateRule: UnifiedPolicyRule = {
  id: 'mcp_server_sensitive_state',
  actions: ['mcp_server.expose_tool', 'mcp_server.expose_resource', 'mcp_server.handle_request'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.mcpServerPolicy;
    if (!policy?.sensitiveStateDenied) return null;

    if (context.sensitivityLevel === 'sensitive') {
      return {
        outcome: 'deny',
        reasonCode: 'sensitive_state_denied',
        message: 'Sensitive runtime state cannot be exposed via local MCP server',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const mcpServerExposeToolRule: UnifiedPolicyRule = {
  id: 'mcp_server_expose_tool',
  actions: ['mcp_server.expose_tool'],
  evaluate(_action, _context, config) {
    const policy = config.policySet?.mcpServerPolicy;
    if (!policy?.exposeRequiresApproval) return null;

    return {
      outcome: 'require_user_approval',
      reasonCode: 'expose_tool_requires_approval',
      message: 'Exposing a tool via local MCP server requires approval',
      matchedRule: this.id,
    };
  },
};

export const mcpServerExposeResourceRule: UnifiedPolicyRule = {
  id: 'mcp_server_expose_resource',
  actions: ['mcp_server.expose_resource'],
  evaluate(_action, _context, config) {
    const policy = config.policySet?.mcpServerPolicy;
    if (!policy?.exposeRequiresApproval) return null;

    return {
      outcome: 'require_user_approval',
      reasonCode: 'expose_resource_requires_approval',
      message: 'Exposing a resource via local MCP server requires approval',
      matchedRule: this.id,
    };
  },
};

export const mcpServerInboundRequestRule: UnifiedPolicyRule = {
  id: 'mcp_server_inbound_request',
  actions: ['mcp_server.handle_request'],
  evaluate(_action, _context, config) {
    const policy = config.policySet?.mcpServerPolicy;
    if (!policy || policy.defaultExposed) return null;

    return {
      outcome: 'require_user_approval',
      reasonCode: 'inbound_request_requires_evaluation',
      message: 'Inbound MCP request requires policy evaluation',
      matchedRule: this.id,
    };
  },
};

export const MCP_SERVER_RULES: UnifiedPolicyRule[] = [
  mcpServerSensitiveStateRule,
  mcpServerExposeToolRule,
  mcpServerExposeResourceRule,
  mcpServerInboundRequestRule,
];
