import type { UnifiedPolicyRule } from '../types';

export const wakeLockAcquireRule: UnifiedPolicyRule = {
  id: 'wake_lock_acquire',
  actions: ['wake_lock.acquire'],
  evaluate(_action, context) {
    const preference = context.wakeLockPreference;
    if (!preference) return null;

    if (!context.hasActiveRunContext) {
      return {
        outcome: 'deny',
        reasonCode: 'no_active_run_context',
        message: 'Wake lock requires an active run context',
        matchedRule: this.id,
      };
    }

    if (preference === 'never') {
      return {
        outcome: 'deny',
        reasonCode: 'wake_lock_preference_never',
        message: 'Wake lock is disabled by user preference',
        matchedRule: this.id,
      };
    }

    if (preference === 'ask_every_time') {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'wake_lock_ask_every_time',
        message: 'Wake lock acquisition requires user approval',
        matchedRule: this.id,
      };
    }

    if (preference === 'allow_agent') {
      return {
        outcome: 'allow',
        reasonCode: 'wake_lock_allowed_by_preference',
        message: 'Wake lock allowed by user preference',
        matchedRule: this.id,
      };
    }

    return null;
  },
};

export const wakeLockReleaseRule: UnifiedPolicyRule = {
  id: 'wake_lock_release',
  actions: ['wake_lock.release'],
  evaluate() {
    return {
      outcome: 'allow',
      reasonCode: 'release_always_allowed',
      message: 'Wake lock release is always permitted',
      matchedRule: this.id,
    };
  },
};

export const WAKE_LOCK_RULES: UnifiedPolicyRule[] = [
  wakeLockAcquireRule,
  wakeLockReleaseRule,
];
