import { describe, it, expect } from 'vitest';
import {
  plannerContextToMessages,
  DECISION_ARRAY_SCHEMA,
} from '@/lib/providers/context-mapper';
import { makePlannerContext, makeUserMessage, makeAssistantMessage } from './provider-test-helpers';

describe('plannerContextToMessages', () => {
  it('produces a system message as the first message', () => {
    const ctx = makePlannerContext();
    const messages = plannerContextToMessages(ctx);
    expect(messages[0].role).toBe('system');
  });

  it('includes system preamble in system message content', () => {
    const ctx = makePlannerContext({ systemPreamble: 'You are an AI agent.' });
    const messages = plannerContextToMessages(ctx);
    expect(messages[0].content).toContain('You are an AI agent.');
  });

  it('includes policies, user model, and active objective in system message', () => {
    const ctx = makePlannerContext({
      policies: 'Never share secrets.',
      userModel: 'Expert developer.',
      activeObjective: 'Build a REST API.',
    });
    const messages = plannerContextToMessages(ctx);
    const system = messages[0].content;
    expect(system).toContain('Never share secrets.');
    expect(system).toContain('Expert developer.');
    expect(system).toContain('Build a REST API.');
  });

  it('includes tool and skill summaries in system message', () => {
    const ctx = makePlannerContext({
      toolSummaries: [{ id: 't1', name: 'calculator', description: 'Does math' }],
      skillSummaries: [{ id: 's1', name: 'translate', description: 'Translates text', capabilities: ['text'] }],
    });
    const messages = plannerContextToMessages(ctx);
    const system = messages[0].content;
    expect(system).toContain('calculator');
    expect(system).toContain('translate');
  });

  it('maps recent turns to user and assistant messages', () => {
    const ctx = makePlannerContext({
      recentRawTurns: [
        makeUserMessage('hi'),
        makeAssistantMessage('hello'),
      ],
    });
    const messages = plannerContextToMessages(ctx);
    const nonSystem = messages.filter((m) => m.role !== 'system');
    expect(nonSystem).toHaveLength(2);
    expect(nonSystem[0].role).toBe('user');
    expect(nonSystem[0].content).toBe('hi');
    expect(nonSystem[1].role).toBe('assistant');
    expect(nonSystem[1].content).toBe('hello');
  });

  it('preserves tool calls on messages', () => {
    const ctx = makePlannerContext({
      recentRawTurns: [
        {
          ...makeAssistantMessage(''),
          toolCalls: [{ toolId: 'web_search', args: { query: 'test' } }],
        },
      ],
    });
    const messages = plannerContextToMessages(ctx);
    const assistantMsg = messages.find((m) => m.role === 'assistant');
    expect(assistantMsg?.toolCalls).toHaveLength(1);
    expect(assistantMsg?.toolCalls?.[0].name).toBe('web_search');
  });

  it('preserves tool results on messages', () => {
    const ctx = makePlannerContext({
      recentRawTurns: [
        {
          ...makeUserMessage(''),
          role: 'tool' as const,
          toolResults: [{ toolId: 'web_search', result: { data: 'ok' }, error: null }],
        },
      ],
    });
    const messages = plannerContextToMessages(ctx);
    const toolMsg = messages.find((m) => m.role === 'tool_result');
    expect(toolMsg?.toolResults).toHaveLength(1);
  });

  it('includes checkpoint summaries in system message when present', () => {
    const ctx = makePlannerContext({
      checkpointSummaries: [
        {
          id: 'cp-1' as never,
          sessionId: 's-1' as never,
          turnRangeStart: 0,
          turnRangeEnd: 10,
          summary: 'User discussed project setup.',
          goals: ['Complete setup'],
          unresolvedItems: [],
          learnedPreferences: [],
          referencedTools: [],
          referencedSkills: [],
          extractedMemoryCandidates: [],
          createdAt: '2025-01-01T00:00:00.000Z' as never,
        },
      ],
    });
    const messages = plannerContextToMessages(ctx);
    expect(messages[0].content).toContain('User discussed project setup.');
  });

  it('includes retrieved memories in system message when present', () => {
    const ctx = makePlannerContext({
      retrievedMemories: [
        { content: 'User prefers TypeScript.', category: 'user', score: 0.95 },
      ],
    });
    const messages = plannerContextToMessages(ctx);
    expect(messages[0].content).toContain('User prefers TypeScript.');
  });

  it('handles empty optional fields gracefully', () => {
    const ctx = makePlannerContext({
      toolSummaries: [],
      skillSummaries: [],
      checkpointSummaries: [],
      retrievedMemories: [],
      recentRawTurns: [],
    });
    const messages = plannerContextToMessages(ctx);
    expect(messages).toHaveLength(1);
    expect(messages[0].role).toBe('system');
  });
});

describe('DECISION_ARRAY_SCHEMA', () => {
  it('is a valid JSON Schema object with type array', () => {
    expect(DECISION_ARRAY_SCHEMA.type).toBe('array');
    expect(DECISION_ARRAY_SCHEMA.items).toBeDefined();
  });

  it('defines anyOf variants for all 12 decision types', () => {
    const items = DECISION_ARRAY_SCHEMA.items as { anyOf: Array<{ properties: { type: { const: string } } }> };
    expect(items.anyOf).toBeDefined();
    expect(items.anyOf.length).toBe(12);

    const types = items.anyOf.map((v) => v.properties.type.const).sort();
    expect(types).toEqual([
      'conversation_compact',
      'finalize_run',
      'marketplace_search',
      'memory_write',
      'request_approval',
      'respond',
      'self_modify_document',
      'skill',
      'skill_generate_local',
      'skill_install',
      'skill_update_local',
      'tool',
    ]);
  });
});
