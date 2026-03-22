import { describe, it, expect } from 'vitest';
import { evaluatePolicy } from '@/lib/runtime/policy-engine';
import type { PolicyCheckResult } from '@/lib/runtime/policy-engine';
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
  it('self_modify_document always requires approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeSelfModifyDocumentDecision());
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(true);
    expect(result.reason).toContain('approval');
  });

  it('memory_write with user category requires approval', () => {
    const result = evaluatePolicy(makePolicySet(), makeMemoryWriteDecision('user', 'test'));
    expect(result.allowed).toBe(true);
    expect(result.requiresApproval).toBe(true);
    expect(result.reason).toContain('approval');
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
    expect(result.requiresApproval).toBe(true);
    // self_modify_document still requires approval even with null policy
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
