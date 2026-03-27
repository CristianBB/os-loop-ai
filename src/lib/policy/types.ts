import type { UUIDv7, WakeLockPreference, PolicySet, AgentSettings } from '@/types';

export type PolicyAction =
  | 'tool.execute'
  | 'filesystem.open'
  | 'filesystem.read'
  | 'filesystem.write'
  | 'filesystem.relink'
  | 'mcp.connect'
  | 'mcp.disconnect'
  | 'mcp.call_tool'
  | 'mcp.request_add_server'
  | 'mcp_server.expose_tool'
  | 'mcp_server.expose_resource'
  | 'mcp_server.handle_request'
  | 'wake_lock.acquire'
  | 'wake_lock.release'
  | 'scheduler.create_task'
  | 'scheduler.modify_task'
  | 'scheduler.delete_task'
  | 'system.get_os_info'
  | 'system.list_tools'
  | 'system.locate_tools'
  | 'system.install_tool'
  | 'system.execute_command'
  | 'system.terminate_command_run'
  | 'system.list_install_recipes'
  | 'system.resolve_install_recipe';

export type PolicyDecisionOutcome = 'allow' | 'deny' | 'require_user_approval';

export interface PolicyDecision {
  readonly outcome: PolicyDecisionOutcome;
  readonly reasonCode: string;
  readonly message: string;
  readonly matchedRule: string;
}

export interface PolicyEvaluationContext {
  readonly skillId?: UUIDv7;
  readonly agentRunId?: UUIDv7;
  readonly userInitiated: boolean;
  readonly targetHandleId?: UUIDv7;
  readonly targetHandleSkillIds?: UUIDv7[];
  readonly targetServerId?: UUIDv7;
  readonly targetServerName?: string;
  readonly targetToolName?: string;
  readonly targetResourceUri?: string;
  readonly serverHealthy?: boolean;
  readonly serverTrusted?: boolean;
  readonly sensitivityLevel?: string;
  readonly existingGrants?: UUIDv7[];
  readonly taskFrequency?: 'high' | 'low';
  readonly taskHasSideEffects?: boolean;
  readonly taskOwnerId?: UUIDv7;
  readonly wakeLockPreference?: WakeLockPreference;
  readonly hasActiveRunContext?: boolean;
  readonly handleExpired?: boolean;
  readonly toolName?: string;
  readonly toolArgs?: Record<string, unknown>;
  readonly bridgeActive?: boolean;
  readonly taskUsesSystemTools?: boolean;
  readonly whitelistedCommands?: ReadonlySet<string>;
}

export interface UnifiedPolicyRule {
  readonly id: string;
  readonly actions: PolicyAction[];
  evaluate(
    action: PolicyAction,
    context: PolicyEvaluationContext,
    config: UnifiedPolicyConfig,
  ): PolicyDecision | null;
}

export interface UnifiedPolicyConfig {
  readonly policySet: PolicySet | null;
  readonly agentSettings: AgentSettings | null;
  readonly skillOverrides: Record<string, SkillPolicyOverride>;
}

export interface SkillPolicyOverride {
  readonly filesystemReadAllowed?: boolean;
  readonly filesystemWriteAllowed?: boolean;
  readonly mcpServersAllowed?: string[];
}

export interface FilesystemPolicyConfig {
  readonly openRequiresApproval: boolean;
  readonly writeRequiresApproval: boolean;
  readonly crossSkillDenied: boolean;
  readonly relinkExpiredRequiresApproval: boolean;
}

export interface McpClientPolicyConfig {
  readonly newServerRequiresApproval: boolean;
  readonly trustedServers: string[];
  readonly highRiskToolPatterns: string[];
  readonly agentRequestedServerAlwaysRequiresApproval: boolean;
}

export interface McpServerPolicyConfig {
  readonly defaultExposed: boolean;
  readonly exposeRequiresApproval: boolean;
  readonly sensitiveStateDenied: boolean;
}

export interface SchedulerPolicyConfig {
  readonly agentTaskRequiresApproval: boolean;
  readonly highFrequencyRequiresApproval: boolean;
  readonly sideEffectTaskRequiresApproval: boolean;
}

export interface SystemToolsPolicyConfig {
  readonly installRequiresApproval: boolean;
  readonly executeRequiresApproval: boolean;
  readonly terminateRequiresApproval: boolean;
}

export interface UnifiedPolicyEngine {
  evaluate(action: PolicyAction, context: PolicyEvaluationContext): PolicyDecision;
}
