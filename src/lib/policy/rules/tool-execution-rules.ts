import type { UnifiedPolicyRule } from '../types';

function extractMcpServerName(toolName: string): string | null {
  if (!toolName.startsWith('mcp_')) return null;
  const rest = toolName.slice(4);
  const underscoreIdx = rest.indexOf('_');
  if (underscoreIdx === -1) return null;
  return rest.slice(0, underscoreIdx);
}

const blockedDocumentRule: UnifiedPolicyRule = {
  id: 'tool_blocked_document',
  actions: ['tool.execute'],
  evaluate(_action, context, _config) {
    if (context.toolName !== 'self_modify_document') return null;
    const docType = (context.toolArgs as Record<string, unknown> | undefined)?.documentType;
    if (docType === 'boot_definition' || docType === 'bootstrap_definition') {
      return {
        outcome: 'deny',
        reasonCode: 'blocked_document_type',
        message: `Modification of ${docType} is blocked — system document`,
        matchedRule: 'tool_blocked_document',
      };
    }
    return null;
  },
};

const skillInstallRule: UnifiedPolicyRule = {
  id: 'tool_skill_install',
  actions: ['tool.execute'],
  evaluate(_action, context, config) {
    if (context.toolName !== 'skill_install') return null;
    if (!config.policySet?.toolApprovalRequirements?.skill_install) return null;
    return {
      outcome: 'require_user_approval',
      reasonCode: 'skill_install_approval',
      message: 'Skill installation requires approval per policy',
      matchedRule: 'tool_skill_install',
    };
  },
};

const skillUninstallRule: UnifiedPolicyRule = {
  id: 'tool_skill_uninstall',
  actions: ['tool.execute'],
  evaluate(_action, context, _config) {
    if (context.toolName !== 'skill_uninstall') return null;
    return {
      outcome: 'require_user_approval',
      reasonCode: 'skill_uninstall_approval',
      message: 'Skill uninstallation requires approval',
      matchedRule: 'tool_skill_uninstall',
    };
  },
};

const sensitiveToolRule: UnifiedPolicyRule = {
  id: 'tool_sensitive_tool',
  actions: ['tool.execute'],
  evaluate(_action, context, config) {
    const toolName = context.toolName;
    if (!toolName) return null;
    if (config.policySet?.toolApprovalRequirements?.[toolName]) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'sensitive_tool_approval',
        message: `Tool ${toolName} requires approval per policy`,
        matchedRule: 'tool_sensitive_tool',
      };
    }
    return null;
  },
};

const sensitiveBindingRule: UnifiedPolicyRule = {
  id: 'tool_sensitive_binding',
  actions: ['tool.execute'],
  evaluate(_action, context, config) {
    const toolName = context.toolName;
    if (!toolName) return null;
    if (config.policySet?.dataSensitivityClassifications?.[toolName] === 'sensitive') {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'sensitive_binding_approval',
        message: `Tool ${toolName} uses sensitive credential binding`,
        matchedRule: 'tool_sensitive_binding',
      };
    }
    return null;
  },
};

const mcpServerAllowlistRule: UnifiedPolicyRule = {
  id: 'tool_mcp_server_allowlist',
  actions: ['tool.execute'],
  evaluate(_action, context, config) {
    const toolName = context.toolName;
    if (!toolName || !toolName.startsWith('mcp_')) return null;

    const allowlist = config.policySet?.mcpServerAllowlist;
    if (!allowlist) return null;

    const serverName = extractMcpServerName(toolName);
    if (!serverName) return null;

    const allAllowed = new Set<string>();
    for (const names of Object.values(allowlist)) {
      for (const n of names) {
        allAllowed.add(n);
      }
    }

    if (allAllowed.size === 0) return null;

    if (!allAllowed.has(serverName)) {
      return {
        outcome: 'deny',
        reasonCode: 'mcp_server_not_allowlisted',
        message: `MCP server "${serverName}" is not in the allowlist`,
        matchedRule: 'tool_mcp_server_allowlist',
      };
    }

    return null;
  },
};

const mcpToolApprovalRule: UnifiedPolicyRule = {
  id: 'tool_mcp_tool_approval',
  actions: ['tool.execute'],
  evaluate(_action, context, config) {
    const toolName = context.toolName;
    if (!toolName || !toolName.startsWith('mcp_')) return null;

    const requirements = config.policySet?.mcpToolApprovalRequirements;
    if (!requirements) return null;

    for (const [pattern, requiresApproval] of Object.entries(requirements)) {
      if (requiresApproval && toolName.startsWith(pattern)) {
        return {
          outcome: 'require_user_approval',
          reasonCode: 'mcp_tool_approval_required',
          message: `MCP tool "${toolName}" requires approval per policy`,
          matchedRule: 'tool_mcp_tool_approval',
        };
      }
    }

    return null;
  },
};

export const TOOL_EXECUTION_RULES: UnifiedPolicyRule[] = [
  blockedDocumentRule,
  skillInstallRule,
  skillUninstallRule,
  sensitiveToolRule,
  sensitiveBindingRule,
  mcpServerAllowlistRule,
  mcpToolApprovalRule,
];
