import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createUnifiedPolicyEngine } from '@/lib/policy/unified-policy-engine';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

describe('Skill + MCP + Filesystem Policy Integration', () => {
  let policyEngine: UnifiedPolicyEngine;
  let events: RuntimeEvent[];

  beforeEach(() => {
    counter = 0;
    events = [];

    const eventBus = createRuntimeEventBus({ idGen, tsGen });
    eventBus.subscribeAll((e) => events.push(e));

    policyEngine = createUnifiedPolicyEngine({
      policyConfigProvider: () => ({
        policySet: {
          id: idGen(),
          documentType: 'policy_set' as const,
          memoryAcceptanceThresholds: {},
          toolApprovalRequirements: { filesystem_open: true },
          dataSensitivityClassifications: {},
          autonomyLimits: {},
          mcpServerAllowlist: { '*': ['github'] },
          createdAt: tsGen(),
          updatedAt: tsGen(),
          version: 1,
        },
        agentSettings: null,
        skillOverrides: {},
      }),
      eventBus,
      idGen,
      tsGen,
    });
  });

  it('MCP tool from allowed server passes policy check', () => {
    const result = policyEngine.evaluate('tool.execute', {
      toolName: 'mcp_github_list_prs',
      userInitiated: false,
    });
    expect(result.outcome).toBe('allow');
  });

  it('MCP tool from disallowed server is denied', () => {
    const result = policyEngine.evaluate('tool.execute', {
      toolName: 'mcp_slack_send',
      userInitiated: false,
    });
    expect(result.outcome).toBe('deny');
    expect(result.message).toContain('slack');
  });

  it('filesystem_open tool triggers require_user_approval', () => {
    const result = policyEngine.evaluate('tool.execute', {
      toolName: 'filesystem_open',
      userInitiated: false,
    });
    expect(result.outcome).toBe('require_user_approval');
  });

  it('non-gated tool like local_datetime passes freely', () => {
    const result = policyEngine.evaluate('tool.execute', {
      toolName: 'local_datetime',
      userInitiated: false,
    });
    expect(result.outcome).toBe('allow');
  });

  it('policy.evaluated events are emitted for non-allow decisions only', () => {
    policyEngine.evaluate('tool.execute', { toolName: 'mcp_github_list_prs', userInitiated: false });
    policyEngine.evaluate('tool.execute', { toolName: 'mcp_slack_send', userInitiated: false });
    policyEngine.evaluate('tool.execute', { toolName: 'filesystem_open', userInitiated: false });

    const policyEvents = events.filter((e) => e.type === 'policy.evaluated');
    // Only deny and require_user_approval emit events (not allow)
    expect(policyEvents).toHaveLength(2);
    expect(policyEvents.map((e) => e.payload.decision)).toEqual(['deny', 'require_user_approval']);
  });
});
