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
  it('requires approval when bridge is active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('system_install_requires_approval');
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

  it('uses standard reason code for recipe-based install', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { installSource: 'recipe' },
    });
    const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('system_install_requires_approval');
  });

  it('uses elevated reason code for custom install', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { installSource: 'custom' },
    });
    const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('system_custom_install_requires_approval');
  });

  it('uses standard reason code when installSource is absent (backward compat)', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { toolId: 'ripgrep' },
    });
    const result = systemInstallToolRule.evaluate('system.install_tool', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('system_install_requires_approval');
  });
});

describe('systemExecuteCommandRule', () => {
  it('requires approval when bridge is active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: true });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
    expect(result!.reasonCode).toBe('system_execute_requires_approval');
  });

  it('denies when bridge is not active', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({ bridgeActive: false });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('deny');
    expect(result!.reasonCode).toBe('bridge_not_active');
  });

  it('allows whitelisted command without approval', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { command: 'ls', args: ['-la'] },
      whitelistedCommands: new Set(['ls', 'git']),
    });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
    expect(result!.reasonCode).toBe('command_whitelisted');
  });

  it('requires approval for non-whitelisted command even when whitelist exists', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { command: 'rm', args: ['-rf', '/'] },
      whitelistedCommands: new Set(['ls', 'git']),
    });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
  });

  it('whitelist matching is case-insensitive', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { command: 'LS' },
      whitelistedCommands: new Set(['ls']),
    });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('allow');
  });

  it('requires approval when whitelist is empty', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { command: 'ls' },
      whitelistedCommands: new Set(),
    });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
  });

  it('requires approval when whitelistedCommands is undefined', () => {
    const config = makeUnifiedPolicyConfig();
    const ctx = makePolicyEvaluationContext({
      bridgeActive: true,
      toolArgs: { command: 'ls' },
    });
    const result = systemExecuteCommandRule.evaluate('system.execute_command', ctx, config);
    expect(result).not.toBeNull();
    expect(result!.outcome).toBe('require_user_approval');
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
