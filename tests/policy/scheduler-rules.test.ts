import { describe, it, expect } from 'vitest';
import {
  schedulerCreateTaskRule,
  schedulerModifyTaskRule,
  schedulerDeleteTaskRule,
} from '@/lib/policy/rules/scheduler-rules';
import type { UUIDv7 } from '@/types';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
  makePolicySet,
} from './policy-test-helpers';

const OWNER_SKILL = '01942e8f-8e3a-7000-8000-00000000000a' as UUIDv7;
const OTHER_SKILL = '01942e8f-8e3a-7000-8000-00000000000b' as UUIDv7;

describe('schedulerCreateTaskRule', () => {
  it('requires approval for high-frequency task with side effects', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: true,
          highFrequencyRequiresApproval: true,
          sideEffectTaskRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      userInitiated: false,
      taskFrequency: 'high',
      taskHasSideEffects: true,
    });
    const result = schedulerCreateTaskRule.evaluate('scheduler.create_task', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
  });

  it('requires approval for agent-created task per policy', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: true,
          highFrequencyRequiresApproval: false,
          sideEffectTaskRequiresApproval: false,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      userInitiated: false,
    });
    const result = schedulerCreateTaskRule.evaluate('scheduler.create_task', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('agent_task_requires_approval');
  });

  it('requires approval for side-effect task', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: false,
          highFrequencyRequiresApproval: false,
          sideEffectTaskRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      userInitiated: false,
      taskHasSideEffects: true,
    });
    const result = schedulerCreateTaskRule.evaluate('scheduler.create_task', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('side_effect_task_requires_approval');
  });

  it('returns null when no scheduler policy configured', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ userInitiated: false });
    const result = schedulerCreateTaskRule.evaluate('scheduler.create_task', ctx, config);
    expect(result).toBeNull();
  });

  it('requires approval when task uses system tools', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: false,
          highFrequencyRequiresApproval: false,
          sideEffectTaskRequiresApproval: false,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      userInitiated: false,
      taskUsesSystemTools: true,
    });
    const result = schedulerCreateTaskRule.evaluate('scheduler.create_task', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('system_tool_task_requires_approval');
  });

  it('skips system tool check when user initiated', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: false,
          highFrequencyRequiresApproval: false,
          sideEffectTaskRequiresApproval: false,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      userInitiated: true,
      taskUsesSystemTools: true,
    });
    const result = schedulerCreateTaskRule.evaluate('scheduler.create_task', ctx, config);
    expect(result).toBeNull();
  });
});

describe('schedulerModifyTaskRule', () => {
  it('requires approval for non-owner modification', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: true,
          highFrequencyRequiresApproval: true,
          sideEffectTaskRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: OTHER_SKILL,
      taskOwnerId: OWNER_SKILL,
      userInitiated: false,
    });
    const result = schedulerModifyTaskRule.evaluate('scheduler.modify_task', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('non_owner_modify_requires_approval');
  });

  it('requires approval when modifying task that uses system tools', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: false,
          highFrequencyRequiresApproval: false,
          sideEffectTaskRequiresApproval: false,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      userInitiated: false,
      taskUsesSystemTools: true,
    });
    const result = schedulerModifyTaskRule.evaluate('scheduler.modify_task', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('system_tool_task_modify_requires_approval');
  });

  it('returns null for owner modification', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: true,
          highFrequencyRequiresApproval: true,
          sideEffectTaskRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: OWNER_SKILL,
      taskOwnerId: OWNER_SKILL,
    });
    const result = schedulerModifyTaskRule.evaluate('scheduler.modify_task', ctx, config);
    expect(result).toBeNull();
  });
});

describe('schedulerDeleteTaskRule', () => {
  it('requires approval for non-owner deletion', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: true,
          highFrequencyRequiresApproval: true,
          sideEffectTaskRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: OTHER_SKILL,
      taskOwnerId: OWNER_SKILL,
      userInitiated: false,
    });
    const result = schedulerDeleteTaskRule.evaluate('scheduler.delete_task', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('non_owner_delete_requires_approval');
  });

  it('returns null for owner deletion', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        schedulerPolicy: {
          agentTaskRequiresApproval: true,
          highFrequencyRequiresApproval: true,
          sideEffectTaskRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      skillId: OWNER_SKILL,
      taskOwnerId: OWNER_SKILL,
    });
    const result = schedulerDeleteTaskRule.evaluate('scheduler.delete_task', ctx, config);
    expect(result).toBeNull();
  });
});
