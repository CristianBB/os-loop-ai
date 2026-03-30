import type { UUIDv7, IsoDateString } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type {
  PolicyAction,
  PolicyDecision,
  PolicyEvaluationContext,
  UnifiedPolicyConfig,
  UnifiedPolicyEngine,
  UnifiedPolicyRule,
} from './types';
import { FILESYSTEM_RULES } from './rules/filesystem-rules';
import { MCP_CLIENT_RULES } from './rules/mcp-client-rules';
import { MCP_SERVER_RULES } from './rules/mcp-server-rules';
import { WAKE_LOCK_RULES } from './rules/wake-lock-rules';
import { SCHEDULER_RULES } from './rules/scheduler-rules';
import { BRIDGE_SYSTEM_RULES } from './rules/bridge-system-rules';
import { TOOL_EXECUTION_RULES } from './rules/tool-execution-rules';

export interface UnifiedPolicyEngineDeps {
  policyConfigProvider: () => UnifiedPolicyConfig;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  customRules?: UnifiedPolicyRule[];
}

const BUILT_IN_RULES: UnifiedPolicyRule[] = [
  ...TOOL_EXECUTION_RULES,
  ...FILESYSTEM_RULES,
  ...MCP_CLIENT_RULES,
  ...MCP_SERVER_RULES,
  ...WAKE_LOCK_RULES,
  ...SCHEDULER_RULES,
  ...BRIDGE_SYSTEM_RULES,
];

const DEFAULT_ALLOW: PolicyDecision = {
  outcome: 'allow',
  reasonCode: 'default_allow',
  message: '',
  matchedRule: 'default',
};

function summarizeContext(context: PolicyEvaluationContext): Record<string, unknown> {
  const summary: Record<string, unknown> = {};
  if (context.skillId) summary.skillId = context.skillId;
  if (context.agentRunId) summary.agentRunId = context.agentRunId;
  summary.userInitiated = context.userInitiated;
  if (context.targetServerName) summary.targetServerName = context.targetServerName;
  if (context.targetToolName) summary.targetToolName = context.targetToolName;
  if (context.targetResourceUri) summary.targetResourceUri = context.targetResourceUri;
  if (context.targetHandleId) summary.targetHandleId = context.targetHandleId;
  if (context.sensitivityLevel) summary.sensitivityLevel = context.sensitivityLevel;
  if (context.wakeLockPreference) summary.wakeLockPreference = context.wakeLockPreference;
  if (context.taskFrequency) summary.taskFrequency = context.taskFrequency;
  if (context.taskHasSideEffects !== undefined) summary.taskHasSideEffects = context.taskHasSideEffects;
  if (context.bridgeActive !== undefined) summary.bridgeActive = context.bridgeActive;
  if (context.taskUsesSystemTools !== undefined) summary.taskUsesSystemTools = context.taskUsesSystemTools;
  return summary;
}

export function createUnifiedPolicyEngine(deps: UnifiedPolicyEngineDeps): UnifiedPolicyEngine {
  const allRules = [...(deps.customRules ?? []), ...BUILT_IN_RULES];

  function evaluate(action: PolicyAction, context: PolicyEvaluationContext): PolicyDecision {
    const config = deps.policyConfigProvider();
    const applicable = allRules.filter((r) => r.actions.includes(action));

    for (const rule of applicable) {
      const decision = rule.evaluate(action, context, config);
      if (decision !== null) {
        if (decision.outcome !== 'allow') {
          deps.eventBus.emit({
            eventId: deps.idGen(),
            runId: context.agentRunId ?? deps.idGen(),
            timestamp: deps.tsGen(),
            type: 'policy.evaluated',
            payload: {
              action,
              contextSummary: summarizeContext(context),
              decision: decision.outcome,
              reasonCode: decision.reasonCode,
              matchedRule: decision.matchedRule,
            },
          });
        }
        return decision;
      }
    }

    return DEFAULT_ALLOW;
  }

  return { evaluate };
}
