import { describe, it, expect } from 'vitest';
import {
  filesystemOpenRule,
  filesystemReadRule,
  filesystemWriteRule,
  filesystemRelinkRule,
} from '@/lib/policy/rules/filesystem-rules';
import type { UUIDv7 } from '@/types';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
  makePolicySet,
} from './policy-test-helpers';

const SKILL_A = '01942e8f-8e3a-7000-8000-00000000000a' as UUIDv7;
const SKILL_B = '01942e8f-8e3a-7000-8000-00000000000b' as UUIDv7;

describe('filesystemOpenRule', () => {
  it('requires approval when not user-initiated', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({ skillId: SKILL_A, userInitiated: false });
    const result = filesystemOpenRule.evaluate('filesystem.open', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('filesystem_open_requires_approval');
  });

  it('allows when user-initiated', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({ skillId: SKILL_A, userInitiated: true });
    const result = filesystemOpenRule.evaluate('filesystem.open', ctx, config);
    expect(result).toBeNull();
  });

  it('returns null when no filesystem policy configured', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ skillId: SKILL_A, userInitiated: false });
    const result = filesystemOpenRule.evaluate('filesystem.open', ctx, config);
    expect(result).toBeNull();
  });
});

describe('filesystemReadRule', () => {
  it('allows read when skill is in granted list', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_A,
      targetHandleSkillIds: [SKILL_A],
    });
    const result = filesystemReadRule.evaluate('filesystem.read', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
    expect(result!.reasonCode).toBe('skill_access_granted');
  });

  it('denies cross-skill read access', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_B,
      targetHandleSkillIds: [SKILL_A],
    });
    const result = filesystemReadRule.evaluate('filesystem.read', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('cross_skill_denied');
  });

  it('returns null when no skill context provided', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({});
    const result = filesystemReadRule.evaluate('filesystem.read', ctx, config);
    expect(result).toBeNull();
  });
});

describe('filesystemWriteRule', () => {
  it('requires approval per policy even when skill matches', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_A,
      targetHandleSkillIds: [SKILL_A],
      userInitiated: false,
    });
    const result = filesystemWriteRule.evaluate('filesystem.write', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('filesystem_write_requires_approval');
  });

  it('denies cross-skill write access', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_B,
      targetHandleSkillIds: [SKILL_A],
    });
    const result = filesystemWriteRule.evaluate('filesystem.write', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('cross_skill_denied');
  });
});

describe('filesystemRelinkRule', () => {
  it('requires approval when handle is expired', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_A,
      handleExpired: true,
    });
    const result = filesystemRelinkRule.evaluate('filesystem.relink', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('relink_expired_requires_approval');
  });

  it('returns null when handle is not expired', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_A,
      handleExpired: false,
    });
    const result = filesystemRelinkRule.evaluate('filesystem.relink', ctx, config);
    expect(result).toBeNull();
  });
});
