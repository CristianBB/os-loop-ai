import { describe, it, expect } from 'vitest';
import { evaluatePolicy } from '@/lib/runtime/policy-engine';
import type { PolicyCheckResult } from '@/lib/runtime/policy-engine';
import type { SkillInstallDecision, ToolDecision, RespondDecision } from '@/types';
import {
  makePolicySet,
  makeRespondDecision,
  makeToolDecision,
  makeSkillDecision,
  makeMemoryWriteDecision,
  makeSelfModifyDocumentDecision,
  makeFinalizeRunDecision,
  makeRequestApprovalDecision,
} from './runtime-test-helpers';

describe('PolicyEngine', () => {
  it('self_modify_document on user_model is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeSelfModifyDocumentDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('self_modify_document on agent_profile is allowed without approval', () => {
    const decision = { type: 'self_modify_document' as const, documentType: 'agent_profile' as const, patch: { name: 'Padawan' } };
    const result = evaluatePolicy(makePolicySet(), decision);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('self_modify_document on identity_definition is allowed without approval', () => {
    const decision = { type: 'self_modify_document' as const, documentType: 'identity_definition' as const, patch: { traits: ['friendly'] } };
    const result = evaluatePolicy(makePolicySet(), decision);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('self_modify_document on boot_definition is blocked', () => {
    const decision = { type: 'self_modify_document' as const, documentType: 'boot_definition' as const, patch: {} };
    const result = evaluatePolicy(makePolicySet(), decision);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('blocked');
  });

  it('self_modify_document on bootstrap_definition is blocked', () => {
    const decision = { type: 'self_modify_document' as const, documentType: 'bootstrap_definition' as const, patch: {} };
    const result = evaluatePolicy(makePolicySet(), decision);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('blocked');
  });

  it('memory_write with user category is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeMemoryWriteDecision('user', 'test'));
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('memory_write with non-user category is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeMemoryWriteDecision('semantic', 'fact'));
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('respond decision is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeRespondDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('tool decision is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeToolDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('skill decision is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeSkillDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('finalize_run is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeFinalizeRunDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('request_approval is allowed without approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeRequestApprovalDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('null PolicySet defaults to permissive', () => {
    const result = evaluatePolicy(null, makeSelfModifyDocumentDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });

  it('custom rules are evaluated before built-in rules', () => {
    const customRule = {
      evaluate: (_ps: unknown, d: { type: string }): PolicyCheckResult | null => {
        if (d.type === 'respond') {
          return { allowed: false, requiresApproval: false, reason: 'Custom block' };
        }
        return null;
      },
    };

    const result = evaluatePolicy(makePolicySet(), makeRespondDecision(), [customRule]);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('Custom block');
  });
});

describe('skillInstallRule', () => {
  it('requires approval when toolApprovalRequirements.skill_install is true', () => {
    const policySet = makePolicySet({
      toolApprovalRequirements: { skill_install: true },
    });
    const decision: SkillInstallDecision = { type: 'skill_install', sourceRepositoryId: 'src-1', skillSlug: 'mp-1' };
    const result = evaluatePolicy(policySet, decision);
    expect(result.requiresApproval).toBe(true);
    expect(result.allowed).toBe(true);
  });

  it('allows skill_install when not in toolApprovalRequirements', () => {
    const policySet = makePolicySet({ toolApprovalRequirements: {} });
    const decision: SkillInstallDecision = { type: 'skill_install', sourceRepositoryId: 'src-1', skillSlug: 'mp-1' };
    const result = evaluatePolicy(policySet, decision);
    expect(result.requiresApproval).toBe(false);
  });
});

describe('sensitiveToolRule', () => {
  it('requires approval when toolId is listed in toolApprovalRequirements', () => {
    const policySet = makePolicySet({
      toolApprovalRequirements: { 'dangerous_tool': true },
    });
    const decision: ToolDecision = { type: 'tool', toolId: 'dangerous_tool', args: {} };
    const result = evaluatePolicy(policySet, decision);
    expect(result.requiresApproval).toBe(true);
    expect(result.allowed).toBe(true);
  });

  it('allows tool when toolId is not in toolApprovalRequirements', () => {
    const policySet = makePolicySet({
      toolApprovalRequirements: { 'other_tool': true },
    });
    const decision: ToolDecision = { type: 'tool', toolId: 'safe_tool', args: {} };
    const result = evaluatePolicy(policySet, decision);
    expect(result.requiresApproval).toBe(false);
  });
});

describe('sensitiveBindingRule', () => {
  it('requires approval when toolId requires credential binding', () => {
    const policySet = makePolicySet({
      dataSensitivityClassifications: { 'api_caller': 'sensitive' },
    });
    const decision: ToolDecision = { type: 'tool', toolId: 'api_caller', args: {} };
    const result = evaluatePolicy(policySet, decision);
    expect(result.requiresApproval).toBe(true);
    expect(result.reason).toContain('sensitive');
  });

  it('allows tool when not classified as sensitive', () => {
    const policySet = makePolicySet({
      dataSensitivityClassifications: {},
    });
    const decision: ToolDecision = { type: 'tool', toolId: 'safe_tool', args: {} };
    const result = evaluatePolicy(policySet, decision);
    expect(result.requiresApproval).toBe(false);
  });
});

describe('default fallthrough', () => {
  it('allows decisions not matching any rule', () => {
    const policySet = makePolicySet();
    const decision: RespondDecision = { type: 'respond', content: 'hello' };
    const result = evaluatePolicy(policySet, decision);
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(false);
  });
});
