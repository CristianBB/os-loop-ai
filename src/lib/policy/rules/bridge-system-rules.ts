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

    // Bridge is the permission authority — always allow sending the request.
    // The bridge itself will prompt the user and may reject.
    return {
      outcome: 'allow',
      reasonCode: 'bridge_delegates_permission',
      message: 'Bridge handles install approval decisions',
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

    // Bridge is the permission authority — whitelist matching and user
    // approval are handled bridge-side. Always allow sending the request.
    return {
      outcome: 'allow',
      reasonCode: 'bridge_delegates_permission',
      message: 'Bridge handles command permission decisions',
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
