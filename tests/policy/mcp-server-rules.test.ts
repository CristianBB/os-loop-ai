import { describe, it, expect } from 'vitest';
import {
  mcpServerExposeToolRule,
  mcpServerExposeResourceRule,
  mcpServerSensitiveStateRule,
  mcpServerInboundRequestRule,
} from '@/lib/policy/rules/mcp-server-rules';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
  makePolicySet,
} from './policy-test-helpers';

describe('mcpServerExposeToolRule', () => {
  it('requires approval to expose a tool', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpServerPolicy: {
          defaultExposed: false,
          exposeRequiresApproval: true,
          sensitiveStateDenied: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      targetToolName: 'some_tool',
    });
    const result = mcpServerExposeToolRule.evaluate('mcp_server.expose_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('expose_tool_requires_approval');
  });

  it('returns null when policy not configured', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({});
    const result = mcpServerExposeToolRule.evaluate('mcp_server.expose_tool', ctx, config);
    expect(result).toBeNull();
  });
});

describe('mcpServerExposeResourceRule', () => {
  it('requires approval to expose a resource', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpServerPolicy: {
          defaultExposed: false,
          exposeRequiresApproval: true,
          sensitiveStateDenied: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      targetResourceUri: 'data://users',
    });
    const result = mcpServerExposeResourceRule.evaluate('mcp_server.expose_resource', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('expose_resource_requires_approval');
  });
});

describe('mcpServerSensitiveStateRule', () => {
  it('denies exposing sensitive capability', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpServerPolicy: {
          defaultExposed: false,
          exposeRequiresApproval: true,
          sensitiveStateDenied: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      sensitivityLevel: 'sensitive',
    });
    const result = mcpServerSensitiveStateRule.evaluate('mcp_server.expose_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('sensitive_state_denied');
  });

  it('returns null for non-sensitive capability', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpServerPolicy: {
          defaultExposed: false,
          exposeRequiresApproval: true,
          sensitiveStateDenied: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      sensitivityLevel: 'normal',
    });
    const result = mcpServerSensitiveStateRule.evaluate('mcp_server.expose_tool', ctx, config);
    expect(result).toBeNull();
  });
});

describe('mcpServerInboundRequestRule', () => {
  it('requires approval for inbound request when not exposed by default', () => {
    const config = makeUnifiedPolicyConfig({
      policySet: makePolicySet({
        mcpServerPolicy: {
          defaultExposed: false,
          exposeRequiresApproval: true,
          sensitiveStateDenied: true,
        },
      }),
    });
    const ctx = makePolicyEvaluationContext({
      targetToolName: 'internal_tool',
    });
    const result = mcpServerInboundRequestRule.evaluate('mcp_server.handle_request', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('inbound_request_requires_evaluation');
  });
});
