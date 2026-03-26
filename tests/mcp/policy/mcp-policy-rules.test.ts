import { describe, it, expect } from 'vitest';
import { mcpServerAllowlistRule, mcpToolApprovalRule } from '@/lib/mcp/policy/mcp-policy-rules';
import type { PolicySet } from '@/types';
import type { ToolCallForPolicy } from '@/lib/runtime/policy-engine';

function makePolicySet(overrides: Partial<PolicySet> = {}): PolicySet {
  return {
    id: '01942e8f-0000-7000-8000-000000000001' as PolicySet['id'],
    documentType: 'policy_set',
    memoryAcceptanceThresholds: {},
    toolApprovalRequirements: {},
    dataSensitivityClassifications: {},
    autonomyLimits: {},
    createdAt: '2025-01-01T00:00:00.000Z' as PolicySet['createdAt'],
    updatedAt: '2025-01-01T00:00:00.000Z' as PolicySet['updatedAt'],
    version: 1,
    ...overrides,
  };
}

function makeToolCall(name: string, args: Record<string, unknown> = {}): ToolCallForPolicy {
  return { name, args };
}

describe('mcpServerAllowlistRule', () => {
  it('returns null for non-MCP tools', () => {
    const policySet = makePolicySet({
      mcpServerAllowlist: { '*': ['github'] },
    });
    const result = mcpServerAllowlistRule.evaluate(policySet, makeToolCall('memory_search'));
    expect(result).toBeNull();
  });

  it('returns null when no allowlist is configured', () => {
    const policySet = makePolicySet();
    const result = mcpServerAllowlistRule.evaluate(policySet, makeToolCall('mcp_github_list_prs'));
    expect(result).toBeNull();
  });

  it('allows MCP tools from allowlisted servers', () => {
    const policySet = makePolicySet({
      mcpServerAllowlist: { '*': ['github'] },
    });
    const result = mcpServerAllowlistRule.evaluate(policySet, makeToolCall('mcp_github_list_prs'));
    expect(result).toBeNull();
  });

  it('blocks MCP tools from servers not in the allowlist', () => {
    const policySet = makePolicySet({
      mcpServerAllowlist: { '*': ['github'] },
    });
    const result = mcpServerAllowlistRule.evaluate(policySet, makeToolCall('mcp_slack_send_message'));
    expect(result).not.toBeNull();
    expect(result!.allowed).toBe(false);
    expect(result!.reason).toContain('slack');
    expect(result!.reason).toContain('not in the allowlist');
  });

  it('collects allowed servers from all context keys', () => {
    const policySet = makePolicySet({
      mcpServerAllowlist: {
        skill_a: ['github'],
        skill_b: ['slack'],
      },
    });

    const githubResult = mcpServerAllowlistRule.evaluate(policySet, makeToolCall('mcp_github_list_prs'));
    expect(githubResult).toBeNull(); // allowed

    const slackResult = mcpServerAllowlistRule.evaluate(policySet, makeToolCall('mcp_slack_send'));
    expect(slackResult).toBeNull(); // allowed

    const dbResult = mcpServerAllowlistRule.evaluate(policySet, makeToolCall('mcp_database_query'));
    expect(dbResult).not.toBeNull(); // blocked
    expect(dbResult!.allowed).toBe(false);
  });
});

describe('mcpToolApprovalRule', () => {
  it('returns null for non-MCP tools', () => {
    const policySet = makePolicySet({
      mcpToolApprovalRequirements: { mcp_: true },
    });
    const result = mcpToolApprovalRule.evaluate(policySet, makeToolCall('memory_search'));
    expect(result).toBeNull();
  });

  it('returns null when no approval requirements configured', () => {
    const policySet = makePolicySet();
    const result = mcpToolApprovalRule.evaluate(policySet, makeToolCall('mcp_github_list_prs'));
    expect(result).toBeNull();
  });

  it('requires approval for matching tool prefix', () => {
    const policySet = makePolicySet({
      mcpToolApprovalRequirements: { mcp_github_: true },
    });
    const result = mcpToolApprovalRule.evaluate(policySet, makeToolCall('mcp_github_delete_repo'));
    expect(result).not.toBeNull();
    expect(result!.allowed).toBe(true);
    expect(result!.requiresApproval).toBe(true);
  });

  it('does not require approval for non-matching prefix', () => {
    const policySet = makePolicySet({
      mcpToolApprovalRequirements: { mcp_github_: true },
    });
    const result = mcpToolApprovalRule.evaluate(policySet, makeToolCall('mcp_slack_send'));
    expect(result).toBeNull();
  });

  it('requires approval for all MCP tools when mcp_ prefix is used', () => {
    const policySet = makePolicySet({
      mcpToolApprovalRequirements: { mcp_: true },
    });
    const result = mcpToolApprovalRule.evaluate(policySet, makeToolCall('mcp_any_tool'));
    expect(result).not.toBeNull();
    expect(result!.requiresApproval).toBe(true);
  });
});
