import { describe, it, expect } from 'vitest';
import {
  wakeLockAcquireRule,
  wakeLockReleaseRule,
} from '@/lib/policy/rules/wake-lock-rules';
import type { UUIDv7 } from '@/types';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
  makeAgentSettings,
} from './policy-test-helpers';

const RUN_ID = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;

describe('wakeLockAcquireRule', () => {
  it('denies when preference is never', () => {
    const config = makeUnifiedPolicyConfig({
      agentSettings: makeAgentSettings({ wakeLockPreference: 'never' }),
    });
    const ctx = makePolicyEvaluationContext({
      agentRunId: RUN_ID,
      wakeLockPreference: 'never',
      hasActiveRunContext: true,
    });
    const result = wakeLockAcquireRule.evaluate('wake_lock.acquire', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('wake_lock_preference_never');
  });

  it('requires approval when preference is ask_every_time', () => {
    const config = makeUnifiedPolicyConfig({
      agentSettings: makeAgentSettings({ wakeLockPreference: 'ask_every_time' }),
    });
    const ctx = makePolicyEvaluationContext({
      agentRunId: RUN_ID,
      wakeLockPreference: 'ask_every_time',
      hasActiveRunContext: true,
    });
    const result = wakeLockAcquireRule.evaluate('wake_lock.acquire', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('wake_lock_ask_every_time');
  });

  it('allows when preference is allow_agent with active run context', () => {
    const config = makeUnifiedPolicyConfig({
      agentSettings: makeAgentSettings({ wakeLockPreference: 'allow_agent' }),
    });
    const ctx = makePolicyEvaluationContext({
      agentRunId: RUN_ID,
      wakeLockPreference: 'allow_agent',
      hasActiveRunContext: true,
    });
    const result = wakeLockAcquireRule.evaluate('wake_lock.acquire', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
    expect(result!.reasonCode).toBe('wake_lock_allowed_by_preference');
  });

  it('denies without active run context', () => {
    const config = makeUnifiedPolicyConfig({
      agentSettings: makeAgentSettings({ wakeLockPreference: 'allow_agent' }),
    });
    const ctx = makePolicyEvaluationContext({
      wakeLockPreference: 'allow_agent',
      hasActiveRunContext: false,
    });
    const result = wakeLockAcquireRule.evaluate('wake_lock.acquire', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('no_active_run_context');
  });
});

describe('wakeLockReleaseRule', () => {
  it('always allows release', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ agentRunId: RUN_ID });
    const result = wakeLockReleaseRule.evaluate('wake_lock.release', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
    expect(result!.reasonCode).toBe('release_always_allowed');
  });
});
