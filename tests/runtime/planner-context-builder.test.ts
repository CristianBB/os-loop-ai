import { describe, it, expect } from 'vitest';
import { buildPlannerContext } from '@/lib/runtime/planner-context-builder';
import {
  makeAgentStateBundle,
  makeUserMessage,
  makeAssistantMessage,
} from './runtime-test-helpers';
import type { ConversationCheckpointSummary, UUIDv7, IsoDateString } from '@/types';

describe('PlannerContextBuilder', () => {
  it('constructs systemPreamble from boot preamble, profile, identity, and soul', () => {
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

    expect(ctx.systemPreamble).toContain('You are OS Loop AI.');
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
});
