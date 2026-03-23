import { describe, it, expect } from 'vitest';
import { buildPlannerContext } from '@/lib/runtime/planner-context-builder';
import {
  makeAgentStateBundle,
  makeAgentSettings,
  makeUserMessage,
  makeAssistantMessage,
} from './runtime-test-helpers';
import { buildRuntimeCapabilitySnapshot } from '@/lib/runtime/runtime-capability-snapshot';
import type { RuntimeCapabilitySnapshotInput } from '@/lib/runtime/runtime-capability-snapshot';
import type { ConversationCheckpointSummary, UUIDv7, IsoDateString, LlmProvider, LlmProviderCapabilities, LlmTextChunk, AgentDecision } from '@/types';

function makeStubProvider(): LlmProvider {
  return {
    id: 'openai',
    name: 'OpenAI',
    capabilities: { streaming: true, functionCalling: true, vision: false, maxContextTokens: 128000 },
    async *generateStream(): AsyncGenerator<LlmTextChunk> { yield { content: '', done: true }; },
    async generateDecisions(): Promise<AgentDecision[]> { return [{ type: 'finalize_run' }]; },
  };
}

function makeTestSnapshot(): ReturnType<typeof buildRuntimeCapabilitySnapshot> {
  return buildRuntimeCapabilitySnapshot({
    llmProvider: makeStubProvider(),
    settings: makeAgentSettings(),
    toolSummaries: [{ id: 't1', name: 'local_datetime', description: 'Get date/time' }],
    skillSummaries: [],
    memoryCount: 5,
    hasApiKey: true,
    vaultHasSecrets: true,
    onboardingStage: 'onboarding_complete',
    locale: 'en',
    pendingApprovalCount: 0,
  });
}

describe('PlannerContextBuilder', () => {
  it('constructs systemPreamble from core prompt, profile, identity, and soul', () => {
    const state = makeAgentStateBundle();
    const ctx = buildPlannerContext({
      agentState: state,
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.systemPreamble).toContain('OS Loop AI');
    expect(ctx.systemPreamble).toContain('Test Agent');
    expect(ctx.systemPreamble).toContain('General assistant');
    expect(ctx.systemPreamble).toContain('helpful');
    expect(ctx.systemPreamble).toContain('Be truthful');
    expect(ctx.systemPreamble).toContain('Integrity');
    expect(ctx.systemPreamble).toContain('Friendly and professional');
  });

  it('handles null documents in AgentStateBundle gracefully', () => {
    const state = makeAgentStateBundle({
      profile: null,
      identity: null,
      soul: null,
      bootDefinition: null,
    });
    const ctx = buildPlannerContext({
      agentState: state,
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.systemPreamble).toBeDefined();
    expect(typeof ctx.systemPreamble).toBe('string');
  });

  it('serializes policies from PolicySet', () => {
    const state = makeAgentStateBundle();
    const ctx = buildPlannerContext({
      agentState: state,
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.policies).toContain('user');
    expect(ctx.policies).toContain('0.8');
  });

  it('serializes userModel from UserModel document', () => {
    const state = makeAgentStateBundle();
    const ctx = buildPlannerContext({
      agentState: state,
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.userModel).toContain('developer');
    expect(ctx.userModel).toContain('programming');
  });

  it('bounds recent raw turns to maxRecentTurns', () => {
    const messages = Array.from({ length: 20 }, (_, i) =>
      makeUserMessage(`Message ${i}`),
    );
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: messages,
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
      maxRecentTurns: 10,
    });

    expect(ctx.recentRawTurns).toHaveLength(10);
    // Should be the last 10 messages
    expect((ctx.recentRawTurns[0].contentBlocks[0] as { text: string }).text).toBe('Message 10');
  });

  it('uses default maxRecentTurns of 15', () => {
    const messages = Array.from({ length: 20 }, (_, i) =>
      makeUserMessage(`Message ${i}`),
    );
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: messages,
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.recentRawTurns).toHaveLength(15);
  });

  it('passes checkpoint summaries through', () => {
    const checkpoint: ConversationCheckpointSummary = {
      id: '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7,
      sessionId: '01942e8f-8e3a-7000-8000-000000000051' as UUIDv7,
      turnRangeStart: 0,
      turnRangeEnd: 20,
      summary: 'Discussion about code quality.',
      goals: ['Improve tests'],
      unresolvedItems: [],
      learnedPreferences: ['User prefers TDD'],
      referencedTools: [],
      referencedSkills: [],
      extractedMemoryCandidates: [],
      createdAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    };

    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [checkpoint],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.checkpointSummaries).toHaveLength(1);
    expect(ctx.checkpointSummaries[0].summary).toBe('Discussion about code quality.');
  });

  it('passes retrieved memories through with content, category, and score', () => {
    const memories = [
      { content: 'User likes TypeScript', category: 'user' as const, score: 0.92 },
      { content: 'Last session discussed memory', category: 'episodic' as const, score: 0.85 },
    ];

    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: memories,
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.retrievedMemories).toHaveLength(2);
    expect(ctx.retrievedMemories[0].content).toBe('User likes TypeScript');
    expect(ctx.retrievedMemories[0].category).toBe('user');
    expect(ctx.retrievedMemories[0].score).toBe(0.92);
  });

  it('passes tool and skill summaries through', () => {
    const tools = [{ id: 't1', name: 'web_search', description: 'Search' }];
    const skills = [{ id: 's1', name: 'summarize', description: 'Summarize', capabilities: ['text'] }];

    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: tools,
      skillSummaries: skills,
      activeObjective: '',
    });

    expect(ctx.toolSummaries).toEqual(tools);
    expect(ctx.skillSummaries).toEqual(skills);
  });

  it('passes active objective through', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: 'Help the user debug their app.',
    });

    expect(ctx.activeObjective).toBe('Help the user debug their app.');
  });

  it('includes runtime capability snapshot when provided', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
      runtimeCapabilities: makeTestSnapshot(),
    });

    expect(ctx.systemPreamble).toContain('## Runtime Status');
    expect(ctx.systemPreamble).toContain('[active]');
    expect(ctx.systemPreamble).toContain('OpenAI');
  });

  it('omits runtime status section when runtimeCapabilities not provided', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.systemPreamble).not.toContain('## Runtime Status');
  });

  it('uses agent name from profile in core prompt', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.systemPreamble).toContain('You are Test Agent, the AI agent inside OS Loop AI');
  });

  it('includes onboarding stage in runtime status when snapshot provided', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
      runtimeCapabilities: makeTestSnapshot(),
    });

    expect(ctx.systemPreamble).toContain('Onboarding: onboarding_complete');
  });

  it('includes locale in runtime status when snapshot provided', () => {
    const snapshot = buildRuntimeCapabilitySnapshot({
      llmProvider: makeStubProvider(),
      settings: makeAgentSettings(),
      toolSummaries: [],
      skillSummaries: [],
      memoryCount: 0,
      hasApiKey: true,
      vaultHasSecrets: false,
      onboardingStage: 'onboarding_complete',
      locale: 'fr',
      pendingApprovalCount: 0,
    });
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
      runtimeCapabilities: snapshot,
    });

    expect(ctx.systemPreamble).toContain('Language: fr');
  });

  it('includes reuse-before-generate section in system preamble', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.systemPreamble).toMatch(/reuse.before.generate/i);
  });

  it('includes self-modification rules in system preamble', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.systemPreamble).toMatch(/self.modif/i);
  });

  it('includes capability explanation structure in system preamble', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
    });

    expect(ctx.systemPreamble).toMatch(/available now/i);
    expect(ctx.systemPreamble).toMatch(/available after setup/i);
  });

  it('passes onboardingStage from snapshot to core prompt for non-complete stage', () => {
    const snapshot = buildRuntimeCapabilitySnapshot({
      llmProvider: makeStubProvider(),
      settings: makeAgentSettings(),
      toolSummaries: [],
      skillSummaries: [],
      memoryCount: 0,
      hasApiKey: false,
      vaultHasSecrets: false,
      onboardingStage: 'environment_ready',
      locale: 'en',
      pendingApprovalCount: 0,
    });
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
      runtimeCapabilities: snapshot,
    });

    expect(ctx.systemPreamble).toContain('## Onboarding Behavior');
    expect(ctx.systemPreamble).toMatch(/API key/i);
  });

  it('omits onboarding section when stage is onboarding_complete', () => {
    const ctx = buildPlannerContext({
      agentState: makeAgentStateBundle(),
      recentRawMessages: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      toolSummaries: [],
      skillSummaries: [],
      activeObjective: '',
      runtimeCapabilities: makeTestSnapshot(),
    });

    expect(ctx.systemPreamble).not.toContain('## Onboarding Behavior');
  });
});
