import type { PolicySet } from '@/types';
import { mcpServerAllowlistRule, mcpToolApprovalRule } from '@/lib/mcp/policy/mcp-policy-rules';

export interface PolicyCheckResult {
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
}

export interface ToolCallForPolicy {
  name: string;
  args: Record<string, unknown>;
}

export interface PolicyRule {
  evaluate(policySet: PolicySet | null, toolCall: ToolCallForPolicy): PolicyCheckResult | null;
}

const blockedDocumentRule: PolicyRule = {
  evaluate(_policySet, toolCall) {
    if (
      toolCall.name === 'self_modify_document' &&
      ((toolCall.args as Record<string, unknown>).documentType === 'boot_definition' ||
        (toolCall.args as Record<string, unknown>).documentType === 'bootstrap_definition')
    ) {
      return {
        allowed: false,
        requiresApproval: false,
        reason: `Modification of ${(toolCall.args as Record<string, unknown>).documentType} is blocked — system document`,
      };
    }
    return null;
  },
};

const skillInstallRule: PolicyRule = {
  evaluate(policySet, toolCall) {
    if (toolCall.name === 'skill_install' && policySet?.toolApprovalRequirements?.skill_install) {
      return {
        allowed: true,
        requiresApproval: true,
        reason: 'Skill installation requires approval per policy',
      };
    }
    return null;
  },
};

const sensitiveToolRule: PolicyRule = {
  evaluate(policySet, toolCall) {
    if (policySet?.toolApprovalRequirements?.[toolCall.name]) {
      return {
        allowed: true,
        requiresApproval: true,
        reason: `Tool ${toolCall.name} requires approval per policy`,
      };
    }
    return null;
  },
};

const skillUninstallRule: PolicyRule = {
  evaluate(_policySet, toolCall) {
    if (toolCall.name === 'skill_uninstall') {
      return {
        allowed: true,
        requiresApproval: true,
        reason: 'Skill uninstallation requires approval',
      };
    }
    return null;
  },
};

const sensitiveBindingRule: PolicyRule = {
  evaluate(policySet, toolCall) {
    if (policySet?.dataSensitivityClassifications?.[toolCall.name] === 'sensitive') {
      return {
        allowed: true,
        requiresApproval: true,
        reason: `Tool ${toolCall.name} uses sensitive credential binding`,
      };
    }
    return null;
  },
};

const BUILT_IN_RULES: PolicyRule[] = [
  blockedDocumentRule,
  skillInstallRule,
  skillUninstallRule,
  sensitiveToolRule,
  sensitiveBindingRule,
  mcpServerAllowlistRule,
  mcpToolApprovalRule,
];

const DEFAULT_ALLOW: PolicyCheckResult = {
  allowed: true,
  requiresApproval: false,
  reason: '',
};

export function evaluatePolicy(
  policySet: PolicySet | null,
  toolCall: ToolCallForPolicy,
  customRules?: PolicyRule[],
): PolicyCheckResult {
  const allRules = [...(customRules ?? []), ...BUILT_IN_RULES];

  for (const rule of allRules) {
    const result = rule.evaluate(policySet, toolCall);
    if (result !== null) {
      return result;
    }
  }

  return DEFAULT_ALLOW;
}
