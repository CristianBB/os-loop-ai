import type { PolicySet, AgentDecision } from '@/types';

export interface PolicyCheckResult {
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
}

export interface PolicyRule {
  evaluate(policySet: PolicySet | null, decision: AgentDecision): PolicyCheckResult | null;
}

const selfModifyRule: PolicyRule = {
  evaluate(_policySet, decision) {
    if (decision.type === 'self_modify_document') {
      return {
        allowed: true,
        requiresApproval: true,
        reason: 'Self-modification requires user approval',
      };
    }
    return null;
  },
};

const userMemoryRule: PolicyRule = {
  evaluate(_policySet, decision) {
    if (decision.type === 'memory_write' && decision.category === 'user') {
      return {
        allowed: true,
        requiresApproval: true,
        reason: 'User memory writes require approval',
      };
    }
    return null;
  },
};

const skillInstallRule: PolicyRule = {
  evaluate(policySet, decision) {
    if (decision.type === 'skill_install' && policySet?.toolApprovalRequirements?.skill_install) {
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
  evaluate(policySet, decision) {
    if (decision.type === 'tool' && policySet?.toolApprovalRequirements?.[decision.toolId]) {
      return {
        allowed: true,
        requiresApproval: true,
        reason: `Tool ${decision.toolId} requires approval per policy`,
      };
    }
    return null;
  },
};

const sensitiveBindingRule: PolicyRule = {
  evaluate(policySet, decision) {
    if (
      decision.type === 'tool' &&
      policySet?.dataSensitivityClassifications?.[decision.toolId] === 'sensitive'
    ) {
      return {
        allowed: true,
        requiresApproval: true,
        reason: `Tool ${decision.toolId} uses sensitive credential binding`,
      };
    }
    return null;
  },
};

const BUILT_IN_RULES: PolicyRule[] = [
  selfModifyRule,
  userMemoryRule,
  skillInstallRule,
  sensitiveToolRule,
  sensitiveBindingRule,
];

const DEFAULT_ALLOW: PolicyCheckResult = {
  allowed: true,
  requiresApproval: false,
  reason: '',
};

export function evaluatePolicy(
  policySet: PolicySet | null,
  decision: AgentDecision,
  customRules?: PolicyRule[],
): PolicyCheckResult {
  const allRules = [...(customRules ?? []), ...BUILT_IN_RULES];

  for (const rule of allRules) {
    const result = rule.evaluate(policySet, decision);
    if (result !== null) {
      return result;
    }
  }

  return DEFAULT_ALLOW;
}
