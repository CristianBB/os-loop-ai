import { describe, it, expect } from 'vitest';
import {
  mcpConnectRule,
  mcpAgentRequestedServerRule,
  mcpHighRiskToolRule,
  mcpUnhealthyServerRule,
  mcpSkillAllowlistRule,
} from '@/lib/policy/rules/mcp-client-rules';
import type { UUIDv7 } from '@/types';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
  makePolicySet,
} from './policy-test-helpers';

const SKILL_A = '01942e8f-8e3a-7000-8000-00000000000a' as UUIDv7;

describe('mcpConnectRule', () => {
  it('requires approval for new untrusted server', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpClientPolicy: {
          newServerRequiresApproval: true,
          trustedServers: ['trusted-server'],
          highRiskToolPatterns: [],
          agentRequestedServerAlwaysRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      targetServerName: 'unknown-server',
      serverTrusted: false,
      userInitiated: false,
    });
    const result = mcpConnectRule.evaluate('mcp.connect', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
  });

  it('allows connection to trusted server', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpClientPolicy: {
          newServerRequiresApproval: true,
          trustedServers: ['trusted-server'],
          highRiskToolPatterns: [],
          agentRequestedServerAlwaysRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      targetServerName: 'trusted-server',
      serverTrusted: true,
    });
    const result = mcpConnectRule.evaluate('mcp.connect', ctx, config);
    expect(result).toBeNull();
  });
});

describe('mcpUnhealthyServerRule', () => {
  it('denies call to unhealthy server', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      serverHealthy: false,
      targetServerName: 'broken-server',
    });
    const result = mcpUnhealthyServerRule.evaluate('mcp.call_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('server_unhealthy');
  });

  it('returns null for healthy server', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ serverHealthy: true });
    const result = mcpUnhealthyServerRule.evaluate('mcp.call_tool', ctx, config);
    expect(result).toBeNull();
  });
});

describe('mcpHighRiskToolRule', () => {
  it('requires approval for tool matching high-risk pattern', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpClientPolicy: {
          newServerRequiresApproval: true,
          trustedServers: [],
          highRiskToolPatterns: ['write_', 'delete_'],
          agentRequestedServerAlwaysRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      targetToolName: 'write_file',
    });
    const result = mcpHighRiskToolRule.evaluate('mcp.call_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('high_risk_tool');
  });

  it('allows safe read tool', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpClientPolicy: {
          newServerRequiresApproval: true,
          trustedServers: [],
          highRiskToolPatterns: ['write_', 'delete_'],
          agentRequestedServerAlwaysRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      targetToolName: 'read_data',
    });
    const result = mcpHighRiskToolRule.evaluate('mcp.call_tool', ctx, config);
    expect(result).toBeNull();
  });
});

describe('mcpAgentRequestedServerRule', () => {
  it('requires approval for agent-requested server addition', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpClientPolicy: {
          newServerRequiresApproval: true,
          trustedServers: [],
          highRiskToolPatterns: [],
          agentRequestedServerAlwaysRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({ userInitiated: false });
    const result = mcpAgentRequestedServerRule.evaluate('mcp.request_add_server', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('agent_requested_server');
  });

  it('returns null when user-initiated', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpClientPolicy: {
          newServerRequiresApproval: true,
          trustedServers: [],
          highRiskToolPatterns: [],
          agentRequestedServerAlwaysRequiresApproval: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({ userInitiated: true });
    const result = mcpAgentRequestedServerRule.evaluate('mcp.request_add_server', ctx, config);
    expect(result).toBeNull();
  });
});

describe('mcpSkillAllowlistRule', () => {
  it('denies tool call when skill has no allowed servers', () => {
    const config = makeUnifiedPolicyConfig({
      skillOverrides: {
        [SKILL_A]: { mcpServersAllowed: ['allowed-server'] },
      },
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_A,
      targetServerName: 'forbidden-server',
    });
    const result = mcpSkillAllowlistRule.evaluate('mcp.call_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('skill_server_not_allowed');
  });

  it('returns null when skill is allowed for server', () => {
    const config = makeUnifiedPolicyConfig({
      skillOverrides: {
        [SKILL_A]: { mcpServersAllowed: ['allowed-server'] },
      },
    });
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_A,
      targetServerName: 'allowed-server',
    });
    const result = mcpSkillAllowlistRule.evaluate('mcp.call_tool', ctx, config);
    expect(result).toBeNull();
  });

  it('returns null when no skill override defined', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      skillId: SKILL_A,
      targetServerName: 'any-server',
    });
    const result = mcpSkillAllowlistRule.evaluate('mcp.call_tool', ctx, config);
    expect(result).toBeNull();
  });
});
