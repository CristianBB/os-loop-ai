import { describe, it, expect } from 'vitest';
import {
  systemReadInfoRule,
  systemInstallToolRule,
  systemExecuteCommandRule,
  systemTerminateCommandRule,
} from '@/lib/policy/rules/bridge-system-rules';
import {
  makeUnifiedPolicyConfig,
  makePolicyEvaluationContext,
} from './policy-test-helpers';

describe('systemReadInfoRule', () => {
  it('denies system.get_os_info when bridge is not active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: false });
    const result = systemReadInfoRule.evaluate('system.get_os_info', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('bridge_not_active');
  });

  it('allows system.get_os_info when bridge is active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemReadInfoRule.evaluate('system.get_os_info', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
  });

  it('allows system.list_tools when bridge is active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemReadInfoRule.evaluate('system.list_tools', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
  });

  it('allows system.locate_tools when bridge is active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemReadInfoRule.evaluate('system.locate_tools', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
  });

  it('denies system.list_tools when bridge is not active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: false });
    const result = systemReadInfoRule.evaluate('system.list_tools', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
  });
});

describe('systemInstallToolRule', () => {
  it('allows when bridge is active (bridge handles approval)', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
    expect(result!.reasonCode).toBe('bridge_delegates_permission');
  });

  it('denies when bridge is not active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: false });
    const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('bridge_not_active');
  });

  it('denies when bridgeActive is undefined', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({});
    const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
  });

  it('delegates to bridge regardless of install source', () => {
    const config = makeUnifiedPolicyConfig();
    for (const installSource of ['recipe', 'custom', undefined]) {
      const ctx = makePolicyEvaluationContext({
        bridgeActive: true,
        toolArgs: installSource ? { installSource } : { toolId: 'ripgrep' },
      });
      const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('allow');
      expect(result!.reasonCode).toBe('bridge_delegates_permission');
    }
  });
});

describe('systemExecuteCommandRule', () => {
  it('allows when bridge is active (bridge handles whitelist and approval)', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
    expect(result!.reasonCode).toBe('bridge_delegates_permission');
  });

  it('denies when bridge is not active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: false });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('bridge_not_active');
  });

  it('delegates to bridge regardless of whitelist state', () => {
    const config = makeUnifiedPolicyConfig();
    // With whitelist, without whitelist, empty whitelist — all delegate to bridge
    const contexts = [
      makePolicyEvaluationContext({ bridgeActive: true, toolArgs: { command: 'ls' }, whitelistedCommands: new Set(['ls']) }),
      makePolicyEvaluationContext({ bridgeActive: true, toolArgs: { command: 'rm' }, whitelistedCommands: new Set(['ls']) }),
      makePolicyEvaluationContext({ bridgeActive: true, toolArgs: { command: 'ls' }, whitelistedCommands: new Set() }),
      makePolicyEvaluationContext({ bridgeActive: true, toolArgs: { command: 'ls' } }),
    ];
    for (const ctx of contexts) {
      const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
      expect(result).not.toBeNull();
      expect(result!.outcome).toBe('allow');
      expect(result!.reasonCode).toBe('bridge_delegates_permission');
    }
  });
});

describe('systemTerminateCommandRule', () => {
  it('allows termination when bridge is active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemTerminateCommandRule.evaluate('system.terminate_command_run', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
    expect(result!.reasonCode).toBe('terminate_auto_allowed');
  });

  it('denies when bridge is not active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: false });
    const result = systemTerminateCommandRule.evaluate('system.terminate_command_run', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('bridge_not_active');
  });
});
