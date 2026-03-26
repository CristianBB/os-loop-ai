import { describe, it, expect } from 'vitest';
import { createUnifiedPolicyEngine } from '@/lib/policy/unified-policy-engine';
import type { PolicyAction, PolicyDecision, PolicyEvaluationContext, UnifiedPolicyConfig, UnifiedPolicyRule } from '@/lib/policy/types';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
  makePolicySet,
  makeAgentSettings,
  makeStubEventBus,
  makeSequentialIdGen,
  makeTimestampGen,
} from './policy-test-helpers';
import type { UUIDv7 } from '@/types';

function makeEngine(configOverrides: Partial<UnifiedPolicyConfig> = {}, customRules?: UnifiedPolicyRule[]) {
  const eventBus = makeStubEventBus();
  const config = makeUnifiedPolicyConfig(configOverrides);
  const engine = createUnifiedPolicyEngine({
    policyConfigProvider: () => config,
    eventBus,
    idGen: makeSequentialIdGen(),
    tsGen: makeTimestampGen(),
    customRules,
  });
  return { engine, eventBus };
}

describe('UnifiedPolicyEngine', () => {
  it('returns default allow for unmatched action', () => {
    const { engine } = makeEngine();
    const result = engine.evaluate(
      'mcp.disconnect',
      makePolicyEvaluationContext({ userInitiated: true }),
    );
    expect(result.outcome).toBe('allow');
    expect(result.reasonCode).toBe('default_allow');
    expect(result.matchedRule).toBe('default');
  });

  it('custom rules are evaluated before built-in rules', () => {
    const customRule: UnifiedPolicyRule = {
      id: 'custom_block_all',
      actions: ['wake_lock.acquire'],
      evaluate() {
        return {
          outcome: 'deny',
          reasonCode: 'custom_block',
          message: 'Custom rule denied',
          matchedRule: 'custom_block_all',
        };
      },
    };

    const { engine } = makeEngine(
      { agentSettings: makeAgentSettings({ wakeLockPreference: 'allow_agent' }) },
      [customRule],
    );

    const result = engine.evaluate(
      'wake_lock.acquire',
      makePolicyEvaluationContext({
        agentRunId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        wakeLockPreference: 'allow_agent',
        hasActiveRunContext: true,
      }),
    );
    expect(result.outcome).toBe('deny');
    expect(result.matchedRule).toBe('custom_block_all');
  });

  it('emits audit event on deny', () => {
    const { engine, eventBus } = makeEngine({
      agentSettings: makeAgentSettings({ wakeLockPreference: 'never' }),
    });

    engine.evaluate(
      'wake_lock.acquire',
      makePolicyEvaluationContext({
        agentRunId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        wakeLockPreference: 'never',
        hasActiveRunContext: true,
      }),
    );

    const policyEvents = eventBus.emitted.filter((e) => e.type === 'policy.evaluated');
    expect(policyEvents).toHaveLength(1);
    expect((policyEvents[0].payload as Record<string, unknown>).decision).toBe('deny');
  });

  it('emits audit event on require_user_approval', () => {
    const { engine, eventBus } = makeEngine({
      agentSettings: makeAgentSettings({ wakeLockPreference: 'ask_every_time' }),
    });

    engine.evaluate(
      'wake_lock.acquire',
      makePolicyEvaluationContext({
        agentRunId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        wakeLockPreference: 'ask_every_time',
        hasActiveRunContext: true,
      }),
    );

    const policyEvents = eventBus.emitted.filter((e) => e.type === 'policy.evaluated');
    expect(policyEvents).toHaveLength(1);
    expect((policyEvents[0].payload as Record<string, unknown>).decision).toBe('require_user_approval');
  });

  it('does not emit audit event on allow', () => {
    const { engine, eventBus } = makeEngine({
      agentSettings: makeAgentSettings({ wakeLockPreference: 'allow_agent' }),
    });

    engine.evaluate(
      'wake_lock.release',
      makePolicyEvaluationContext({
        agentRunId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
      }),
    );

    const policyEvents = eventBus.emitted.filter((e) => e.type === 'policy.evaluated');
    expect(policyEvents).toHaveLength(0);
  });

  it('filesystem.read cross-skill denied end-to-end', () => {
    const { engine } = makeEngine({
      policySet: makePolicySet({
        filesystemPolicy: {
          openRequiresApproval: true,
          writeRequiresApproval: true,
          crossSkillDenied: true,
          relinkExpiredRequiresApproval: true,
        },
      }),
    });

    const result = engine.evaluate(
      'filesystem.read',
      makePolicyEvaluationContext({
        skillId: '01942e8f-8e3a-7000-8000-00000000000b' as UUIDv7,
        targetHandleSkillIds: ['01942e8f-8e3a-7000-8000-00000000000a' as UUIDv7],
      }),
    );

    expect(result.outcome).toBe('deny');
    expect(result.reasonCode).toBe('cross_skill_denied');
  });

  it('mcp.request_add_server agent-requested requires approval end-to-end', () => {
    const { engine } = makeEngine({
      policySet: makePolicySet({
        mcpClientPolicy: {
          newServerRequiresApproval: true,
          trustedServers: [],
          highRiskToolPatterns: [],
          agentRequestedServerAlwaysRequiresApproval: true,
        },
      }),
    });

    const result = engine.evaluate(
      'mcp.request_add_server',
      makePolicyEvaluationContext({ userInitiated: false }),
    );

    expect(result.outcome).toBe('require_user_approval');
    expect(result.reasonCode).toBe('agent_requested_server');
  });
});
