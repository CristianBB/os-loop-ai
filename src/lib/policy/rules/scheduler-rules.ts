import type { UnifiedPolicyRule } from '../types';

export const schedulerCreateTaskRule: UnifiedPolicyRule = {
  id: 'scheduler_create_task',
  actions: ['scheduler.create_task'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.schedulerPolicy;
    if (!policy) return null;

    if (context.userInitiated) return null;

    if (context.taskUsesSystemTools) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'system_tool_task_requires_approval',
        message: 'Creating a scheduled task that uses system tools requires approval',
        matchedRule: this.id,
      };
    }

    if (policy.sideEffectTaskRequiresApproval && context.taskHasSideEffects) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'side_effect_task_requires_approval',
        message: 'Creating a scheduled task with side effects requires approval',
        matchedRule: this.id,
      };
    }

    if (policy.highFrequencyRequiresApproval && context.taskFrequency === 'high') {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'high_frequency_task_requires_approval',
        message: 'Creating a high-frequency scheduled task requires approval',
        matchedRule: this.id,
      };
    }

    if (policy.agentTaskRequiresApproval) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'agent_task_requires_approval',
        message: 'Agent-created scheduled tasks require approval',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const schedulerModifyTaskRule: UnifiedPolicyRule = {
  id: 'scheduler_modify_task',
  actions: ['scheduler.modify_task'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.schedulerPolicy;
    if (!policy) return null;

    if (context.taskUsesSystemTools) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'system_tool_task_modify_requires_approval',
        message: 'Modifying a scheduled task that uses system tools requires approval',
        matchedRule: this.id,
      };
    }

    if (context.skillId && context.taskOwnerId && context.skillId !== context.taskOwnerId) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'non_owner_modify_requires_approval',
        message: 'Modifying a task owned by another skill requires approval',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const schedulerDeleteTaskRule: UnifiedPolicyRule = {
  id: 'scheduler_delete_task',
  actions: ['scheduler.delete_task'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.schedulerPolicy;
    if (!policy) return null;

    if (context.skillId && context.taskOwnerId && context.skillId !== context.taskOwnerId) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'non_owner_delete_requires_approval',
        message: 'Deleting a task owned by another skill requires approval',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const SCHEDULER_RULES: UnifiedPolicyRule[] = [
  schedulerCreateTaskRule,
  schedulerModifyTaskRule,
  schedulerDeleteTaskRule,
];
