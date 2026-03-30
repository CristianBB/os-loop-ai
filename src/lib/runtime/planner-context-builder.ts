import type {
  PlannerContext,
  ConversationMessage,
  ConversationCheckpointSummary,
  MemoryCategory,
} from '@/types';
import type { AgentStateBundle } from '@/lib/agent/types';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';
import type { RuntimeCapabilitySnapshot } from '@/lib/runtime/runtime-capability-snapshot';
import { formatCapabilitySnapshotForPrompt } from '@/lib/runtime/runtime-capability-snapshot';

export interface PlannerContextBuilderInput {
  agentState: AgentStateBundle;
  recentRawMessages: ConversationMessage[];
  checkpointSummaries: ConversationCheckpointSummary[];
  retrievedMemories: Array<{ content: string; category: MemoryCategory; score: number }>;
  activeObjective: string;
  maxRecentTurns?: number;
  runtimeCapabilities?: RuntimeCapabilitySnapshot;
}

const DEFAULT_MAX_RECENT_TURNS = 15;

function buildSystemPreamble(
  agentState: AgentStateBundle,
  runtimeCapabilities?: RuntimeCapabilitySnapshot,
): string {
  const parts: string[] = [];

  const agentName = agentState.profile?.name ?? 'Loop';
  const language = agentState.settings?.preferredLanguage ?? 'en';
  const onboardingStage = runtimeCapabilities?.onboardingStage ?? 'onboarding_complete';

  parts.push(buildCoreAgentPrompt({
    agentName,
    language,
    onboardingStage,
    bridgeStatus: runtimeCapabilities?.bridgeRawStatus,
    bridgeConnected: runtimeCapabilities?.bridgeConnected,
    bridgeCapabilities: runtimeCapabilities?.bridgeCapabilities,
  }));

  if (agentState.profile?.bio) {
    parts.push(`Bio: ${agentState.profile.bio}`);
  }

  if (agentState.identity) {
    const traits = agentState.identity.traits.join(', ');
    const anchors = agentState.identity.behavioralAnchors.join(', ');
    parts.push(
      `Role: ${agentState.identity.roleDefinition}. Traits: ${traits}. Behavioral anchors: ${anchors}.`,
    );
  }

  if (agentState.soul) {
    const principles = agentState.soul.principles.join(', ');
    const values = agentState.soul.values.join(', ');
    const tone = agentState.soul.toneGuidelines.join(', ');
    parts.push(`Principles: ${principles}. Values: ${values}. Tone: ${tone}.`);
  }

  if (runtimeCapabilities) {
    parts.push(formatCapabilitySnapshotForPrompt(runtimeCapabilities));
  }

  return parts.join('\n\n');
}

function buildPoliciesString(agentState: AgentStateBundle): string {
  if (!agentState.policySet) return '';

  const ps = agentState.policySet;
  const parts: string[] = [];

  if (Object.keys(ps.memoryAcceptanceThresholds).length > 0) {
    parts.push(`Memory acceptance thresholds: ${JSON.stringify(ps.memoryAcceptanceThresholds)}`);
  }
  if (Object.keys(ps.toolApprovalRequirements).length > 0) {
    parts.push(`Tool approval requirements: ${JSON.stringify(ps.toolApprovalRequirements)}`);
  }
  if (Object.keys(ps.autonomyLimits).length > 0) {
    parts.push(`Autonomy limits: ${JSON.stringify(ps.autonomyLimits)}`);
  }

  return parts.join('\n');
}

function buildCurrentDocumentsSection(agentState: AgentStateBundle): string {
  const sections: string[] = [];

  const docEntries: Array<{ name: string; data: unknown }> = [
    { name: 'agent_profile', data: agentState.profile },
    { name: 'user_model', data: agentState.userModel },
    { name: 'identity_definition', data: agentState.identity },
    { name: 'soul_definition', data: agentState.soul },
    { name: 'policy_set', data: agentState.policySet },
  ];

  for (const { name, data } of docEntries) {
    if (data) {
      sections.push(`### ${name}\n${JSON.stringify(data, null, 2)}`);
    } else {
      sections.push(`### ${name}\n(empty — not yet initialized)`);
    }
  }

  return `## Current Agent Documents (use self_modify_document to update these)\n\n${sections.join('\n\n')}`;
}

function buildUserModelString(agentState: AgentStateBundle): string {
  if (!agentState.userModel) return '';

  const um = agentState.userModel;
  const parts: string[] = [];

  if (Object.keys(um.preferences).length > 0) {
    parts.push(`Preferences: ${JSON.stringify(um.preferences)}`);
  }
  if (Object.keys(um.context).length > 0) {
    parts.push(`Context: ${JSON.stringify(um.context)}`);
  }
  if (um.communicationPatterns.length > 0) {
    parts.push(`Communication patterns: ${um.communicationPatterns.join(', ')}`);
  }
  if (um.expertiseAreas.length > 0) {
    parts.push(`Expertise areas: ${um.expertiseAreas.join(', ')}`);
  }

  return parts.join('\n');
}

export function buildPlannerContext(input: PlannerContextBuilderInput): PlannerContext {
  const maxTurns = input.maxRecentTurns ?? DEFAULT_MAX_RECENT_TURNS;
  const recentRawTurns =
    input.recentRawMessages.length > maxTurns
      ? input.recentRawMessages.slice(-maxTurns)
      : input.recentRawMessages;

  return {
    systemPreamble: buildSystemPreamble(input.agentState, input.runtimeCapabilities),
    policies: buildPoliciesString(input.agentState),
    userModel: buildUserModelString(input.agentState),
    currentDocuments: buildCurrentDocumentsSection(input.agentState),
    checkpointSummaries: input.checkpointSummaries,
    retrievedMemories: input.retrievedMemories,
    recentRawTurns,
    activeObjective: input.activeObjective,
  };
}
