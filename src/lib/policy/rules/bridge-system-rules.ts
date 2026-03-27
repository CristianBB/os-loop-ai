import type { UnifiedPolicyRule } from '../types';

export const systemReadInfoRule: UnifiedPolicyRule = {
  id: 'system_read_info',
  actions: ['system.get_os_info', 'system.list_tools', 'system.locate_tools', 'system.list_install_recipes', 'system.resolve_install_recipe'],
  evaluate(_action, context) {
    if (!context.bridgeActive) {
      return {
        outcome: 'deny',
        reasonCode: 'bridge_not_active',
        message: 'Bridge must be active for system information queries',
        matchedRule: this.id,
      };
    }

    return {
      outcome: 'allow',
      reasonCode: 'bridge_read_auto_allowed',
      message: '',
      matchedRule: this.id,
    };
  },
};

export const systemInstallToolRule: UnifiedPolicyRule = {
  id: 'system_install_tool',
  actions: ['system.install_tool'],
  evaluate(_action, context) {
    if (!context.bridgeActive) {
      return {
        outcome: 'deny',
        reasonCode: 'bridge_not_active',
        message: 'Bridge must be active for system tool installation',
        matchedRule: this.id,
      };
    }

    const installSource = context.toolArgs?.installSource;
    if (installSource === 'custom') {
      return {
        outcome: 'require_user_approval',
        reasonCode: 'system_custom_install_requires_approval',
        message: 'Custom tool installation (no curated recipe available) requires user approval',
        matchedRule: this.id,
      };
    }

    return {
      outcome: 'require_user_approval',
      reasonCode: 'system_install_requires_approval',
      message: 'Installing a system tool requires user approval',
      matchedRule: this.id,
    };
  },
};

export const systemExecuteCommandRule: UnifiedPolicyRule = {
  id: 'system_execute_command',
  actions: ['system.execute_command'],
  evaluate(_action, context) {
    if (!context.bridgeActive) {
      return {
        outcome: 'deny',
        reasonCode: 'bridge_not_active',
        message: 'Bridge must be active for system command execution',
        matchedRule: this.id,
      };
    }

    const command = context.toolArgs?.command;
    if (typeof command === 'string' && context.whitelistedCommands?.has(command.trim().toLowerCase())) {
      return {
        outcome: 'allow',
        reasonCode: 'command_whitelisted',
        message: '',
        matchedRule: this.id,
      };
    }

    return {
      outcome: 'require_user_approval',
      reasonCode: 'system_execute_requires_approval',
      message: 'Executing a system command requires user approval',
      matchedRule: this.id,
    };
  },
};

export const systemTerminateCommandRule: UnifiedPolicyRule = {
  id: 'system_terminate_command',
  actions: ['system.terminate_command_run'],
  evaluate(_action, context) {
    if (!context.bridgeActive) {
      return {
        outcome: 'deny',
        reasonCode: 'bridge_not_active',
        message: 'Bridge must be active for command termination',
        matchedRule: this.id,
      };
    }

    return {
      outcome: 'allow',
      reasonCode: 'terminate_auto_allowed',
      message: '',
      matchedRule: this.id,
    };
  },
};

export const BRIDGE_SYSTEM_RULES: UnifiedPolicyRule[] = [
  systemReadInfoRule,
  systemInstallToolRule,
  systemExecuteCommandRule,
  systemTerminateCommandRule,
];
