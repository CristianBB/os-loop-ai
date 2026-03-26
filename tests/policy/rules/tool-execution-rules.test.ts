import { describe, it, expect } from 'vitest';
import { TOOL_EXECUTION_RULES } from '@/lib/policy/rules/tool-execution-rules';
import type { PolicyDecision, PolicyEvaluationContext, UnifiedPolicyConfig } from '@/lib/policy/types';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
  makePolicySet,
} from '../policy-test-helpers';

function evaluate(
  rules: typeof TOOL_EXECUTION_RULES,
  context: PolicyEvaluationContext,
  config: UnifiedPolicyConfig,
): PolicyDecision | null {
  for (const rule of rules) {
    const decision = rule.evaluate('tool.execute', context, config);
    if (decision !== null) return decision;
  }
  return null;
}

describe('Tool Execution Rules', () => {
  describe('blockedDocumentRule', () => {
    it('denies self_modify_document with boot_definition', () => {
      const config = makeUnifiedPolicyConfig();
      const ctx = makePolicyEvaluationContext({
        toolName: 'self_modify_document',
        toolArgs: { documentType: 'boot_definition' },
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('deny');
      expect(result!.reasonCode).toBe('blocked_document_type');
    });

    it('denies self_modify_document with bootstrap_definition', () => {
      const config = makeUnifiedPolicyConfig();
      const ctx = makePolicyEvaluationContext({
        toolName: 'self_modify_document',
        toolArgs: { documentType: 'bootstrap_definition' },
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('deny');
    });

    it('allows self_modify_document with other document types', () => {
      const config = makeUnifiedPolicyConfig();
      const ctx = makePolicyEvaluationContext({
        toolName: 'self_modify_document',
        toolArgs: { documentType: 'identity_definition' },
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      // Should not match the blocked document rule
      expect(result === null || result.reasonCode !== 'blocked_document_type').toBe(true);
    });
  });

  describe('skillInstallRule', () => {
    it('requires approval when toolApprovalRequirements includes skill_install', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          toolApprovalRequirements: { skill_install: true },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'skill_install',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('require_user_approval');
      expect(result!.reasonCode).toBe('skill_install_approval');
    });

    it('does not trigger when skill_install not in requirements', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          toolApprovalRequirements: {},
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'skill_install',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'skill_install_approval').toBe(true);
    });
  });

  describe('skillUninstallRule', () => {
    it('always requires approval for skill_uninstall', () => {
      const config = makeUnifiedPolicyConfig();
      const ctx = makePolicyEvaluationContext({
        toolName: 'skill_uninstall',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('require_user_approval');
      expect(result!.reasonCode).toBe('skill_uninstall_approval');
    });
  });

  describe('sensitiveToolRule', () => {
    it('requires approval when tool is in toolApprovalRequirements', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          toolApprovalRequirements: { send_email: true },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'send_email',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('require_user_approval');
      expect(result!.reasonCode).toBe('sensitive_tool_approval');
    });

    it('does not trigger for tools not in requirements', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          toolApprovalRequirements: { send_email: true },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'search_memory',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'sensitive_tool_approval').toBe(true);
    });
  });

  describe('sensitiveBindingRule', () => {
    it('requires approval when tool uses sensitive binding', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          dataSensitivityClassifications: { api_key_tool: 'sensitive' },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'api_key_tool',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('require_user_approval');
      expect(result!.reasonCode).toBe('sensitive_binding_approval');
    });

    it('does not trigger for non-sensitive classifications', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          dataSensitivityClassifications: { api_key_tool: 'public' },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'api_key_tool',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'sensitive_binding_approval').toBe(true);
    });
  });

  describe('mcpServerAllowlistRule', () => {
    it('denies MCP tools from non-allowlisted servers', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          mcpServerAllowlist: { default: ['trusted-server'] },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'mcp_untrusted_some_tool',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('deny');
      expect(result!.reasonCode).toBe('mcp_server_not_allowlisted');
    });

    it('allows MCP tools from allowlisted servers', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          mcpServerAllowlist: { default: ['trusted'] },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'mcp_trusted_some_tool',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'mcp_server_not_allowlisted').toBe(true);
    });

    it('skips when no allowlist is defined', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({}),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'mcp_any_some_tool',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'mcp_server_not_allowlisted').toBe(true);
    });

    it('skips for non-MCP tools', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          mcpServerAllowlist: { default: ['trusted-server'] },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'search_memory',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'mcp_server_not_allowlisted').toBe(true);
    });
  });

  describe('mcpToolApprovalRule', () => {
    it('requires approval for MCP tools matching patterns', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          mcpToolApprovalRequirements: { 'mcp_server_dangerous': true },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'mcp_server_dangerous_action',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('require_user_approval');
      expect(result!.reasonCode).toBe('mcp_tool_approval_required');
    });

    it('skips for non-matching patterns', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          mcpToolApprovalRequirements: { 'mcp_server_dangerous': true },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'mcp_server_safe_action',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'mcp_tool_approval_required').toBe(true);
    });

    it('skips for non-MCP tools', () => {
      const config = makeUnifiedPolicyConfig({
        policySet: makePolicySet({
          mcpToolApprovalRequirements: { 'mcp_server_dangerous': true },
        }),
      });
      const ctx = makePolicyEvaluationContext({
        toolName: 'search_memory',
      });
      const result = evaluate(TOOL_EXECUTION_RULES, ctx, config);
      expect(result === null || result.reasonCode !== 'mcp_tool_approval_required').toBe(true);
    });
  });

  it('all rules target tool.execute action', () => {
    for (const rule of TOOL_EXECUTION_RULES) {
      expect(rule.actions).toContain('tool.execute');
    }
  });
});
