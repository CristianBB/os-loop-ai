import type { UnifiedPolicyRule, PolicyDecision } from '../types';

export const filesystemOpenRule: UnifiedPolicyRule = {
  id: 'filesystem_open',
  actions: ['filesystem.open'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.filesystemPolicy;
    if (!policy?.openRequiresApproval) return null;

    if (context.userInitiated) return null;

    return {
      outcome: 'require_user_approval',
      reasonCode: 'filesystem_open_requires_approval',
      message: 'Opening a new file or directory requires user approval',
      matchedRule: this.id,
    };
  },
};

export const filesystemReadRule: UnifiedPolicyRule = {
  id: 'filesystem_read',
  actions: ['filesystem.read'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.filesystemPolicy;
    if (!context.skillId || !context.targetHandleSkillIds) return null;

    if (policy?.crossSkillDenied && !context.targetHandleSkillIds.includes(context.skillId)) {
      return {
        outcome: 'deny',
        reasonCode: 'cross_skill_denied',
        message: `Skill ${context.skillId} is not authorized to read this handle`,
        matchedRule: this.id,
      };
    }

    if (context.targetHandleSkillIds.includes(context.skillId)) {
      return {
        outcome: 'allow',
        reasonCode: 'skill_access_granted',
        message: 'Skill has been granted access to this handle',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const filesystemWriteRule: UnifiedPolicyRule = {
  id: 'filesystem_write',
  actions: ['filesystem.write'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.filesystemPolicy;

    if (context.skillId && context.targetHandleSkillIds) {
      if (policy?.crossSkillDenied && !context.targetHandleSkillIds.includes(context.skillId)) {
        return {
          outcome: 'deny',
          reasonCode: 'cross_skill_denied',
          message: `Skill ${context.skillId} is not authorized to write to this handle`,
          matchedRule: this.id,
        };
      }
    }

    if (policy?.writeRequiresApproval && !context.userInitiated) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'filesystem_write_requires_approval',
        message: 'Writing to a file requires user approval',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const filesystemRelinkRule: UnifiedPolicyRule = {
  id: 'filesystem_relink',
  actions: ['filesystem.relink'],
  evaluate(_action, context, config) {
    const policy = config.policySet?.filesystemPolicy;
    if (!policy?.relinkExpiredRequiresApproval) return null;

    if (context.handleExpired) {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'relink_expired_requires_approval',
        message: 'Relinking an expired handle requires user approval',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const FILESYSTEM_RULES: UnifiedPolicyRule[] = [
  filesystemOpenRule,
  filesystemReadRule,
  filesystemWriteRule,
  filesystemRelinkRule,
];
