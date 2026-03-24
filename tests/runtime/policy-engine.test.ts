import { describe, it, expect } from 'vitest';
import { evaluatePolicy } from '@/lib/runtime/policy-engine';
import type { PolicyCheckResult, ToolCallForPolicy } from '@/lib/runtime/policy-engine';
import { makePolicySet } from './runtime-test-helpers';

describe('PolicyEngine', () => {
  it('self_modify_document on user_model is allowed without approval', () => {
    const toolCall: ToolCallForPolicy = { name: 'self_modify_document', args: { documentType: 'user_model', patch: { preferences: { theme: 'dark' } } } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('self_modify_document on agent_profile is allowed without approval', () => {
    const toolCall: ToolCallForPolicy = { name: 'self_modify_document', args: { documentType: 'agent_profile', patch: { name: 'Padawan' } } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('self_modify_document on identity_definition is allowed without approval', () => {
    const toolCall: ToolCallForPolicy = { name: 'self_modify_document', args: { documentType: 'identity_definition', patch: { traits: ['friendly'] } } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('self_modify_document on boot_definition is blocked', () => {
    const toolCall: ToolCallForPolicy = { name: 'self_modify_document', args: { documentType: 'boot_definition', patch: {} } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('blocked');
  });

  it('self_modify_document on bootstrap_definition is blocked', () => {
    const toolCall: ToolCallForPolicy = { name: 'self_modify_document', args: { documentType: 'bootstrap_definition', patch: {} } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('blocked');
  });

  it('memory_write tool is allowed without approval', () => {
    const toolCall: ToolCallForPolicy = { name: 'memory_write', args: { category: 'user', content: 'test' } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('web_search tool is allowed without approval', () => {
    const toolCall: ToolCallForPolicy = { name: 'web_search', args: { query: 'test' } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('null PolicySet defaults to permissive', () => {
    const toolCall: ToolCallForPolicy = { name: 'self_modify_document', args: { documentType: 'user_model', patch: {} } };
    const result = evaluatePolicy(null, toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('custom rules are evaluated before built-in rules', () => {
    const customRule = {
      evaluate: (_ps: unknown, tc: ToolCallForPolicy): PolicyCheckResult | null => {
        if (tc.name === 'web_search') {
          return { allowed: false, requiresApproval: false, reason: 'Custom block' };
        }
        return null;
      },
    };

    const toolCall: ToolCallForPolicy = { name: 'web_search', args: {} };
    const result = evaluatePolicy(makePolicySet(), toolCall, [customRule]);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('Custom block');
  });
});

describe('skillInstallRule', () => {
  it('requires approval when toolApprovalRequirements.skill_install is true', () => {
    const policySet = makePolicySet({
      toolApprovalRequirements: { skill_install: true },
    });
    const toolCall: ToolCallForPolicy = { name: 'skill_install', args: { sourceRepositoryId: 'src-1', skillSlug: 'mp-1' } };
    const result = evaluatePolicy(policySet, toolCall);
    expect(result.requiresApproval).toBe(true);
    expect(result.allowed).toBe(true);
  });

  it('allows skill_install when not in toolApprovalRequirements', () => {
    const policySet = makePolicySet({ toolApprovalRequirements: {} });
    const toolCall: ToolCallForPolicy = { name: 'skill_install', args: { sourceRepositoryId: 'src-1', skillSlug: 'mp-1' } };
    const result = evaluatePolicy(policySet, toolCall);
    expect(result.requiresApproval).toBe(false);
  });
});

describe('skillUninstallRule', () => {
  it('always requires approval for skill_uninstall', () => {
    const toolCall: ToolCallForPolicy = { name: 'skill_uninstall', args: { skillId: 'skill-1' } };
    const result = evaluatePolicy(makePolicySet(), toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(true);
    expect(result.reason).toContain('uninstall');
  });

  it('requires approval even with null PolicySet', () => {
    const toolCall: ToolCallForPolicy = { name: 'skill_uninstall', args: { skillId: 'skill-1' } };
    const result = evaluatePolicy(null, toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(true);
  });
});

describe('sensitiveToolRule', () => {
  it('requires approval when tool name is listed in toolApprovalRequirements', () => {
    const policySet = makePolicySet({
      toolApprovalRequirements: { 'dangerous_tool': true },
    });
    const toolCall: ToolCallForPolicy = { name: 'dangerous_tool', args: {} };
    const result = evaluatePolicy(policySet, toolCall);
    expect(result.requiresApproval).toBe(true);
    expect(result.allowed).toBe(true);
  });

  it('allows tool when name is not in toolApprovalRequirements', () => {
    const policySet = makePolicySet({
      toolApprovalRequirements: { 'other_tool': true },
    });
    const toolCall: ToolCallForPolicy = { name: 'safe_tool', args: {} };
    const result = evaluatePolicy(policySet, toolCall);
    expect(result.requiresApproval).toBe(false);
  });
});

describe('sensitiveBindingRule', () => {
  it('requires approval when tool name requires credential binding', () => {
    const policySet = makePolicySet({
      dataSensitivityClassifications: { 'api_caller': 'sensitive' },
    });
    const toolCall: ToolCallForPolicy = { name: 'api_caller', args: {} };
    const result = evaluatePolicy(policySet, toolCall);
    expect(result.requiresApproval).toBe(true);
    expect(result.reason).toContain('sensitive');
  });

  it('allows tool when not classified as sensitive', () => {
    const policySet = makePolicySet({
      dataSensitivityClassifications: {},
    });
    const toolCall: ToolCallForPolicy = { name: 'safe_tool', args: {} };
    const result = evaluatePolicy(policySet, toolCall);
    expect(result.requiresApproval).toBe(false);
  });
});

describe('default fallthrough', () => {
  it('allows tool calls not matching any rule', () => {
    const policySet = makePolicySet();
    const toolCall: ToolCallForPolicy = { name: 'generic_tool', args: {} };
    const result = evaluatePolicy(policySet, toolCall);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });
});
