import { describe, it, expect } from 'vitest';
import { parseDecisionsFromJson } from '@/lib/providers/response-parser';
import { ProviderError } from '@/lib/providers/provider-error';

describe('parseDecisionsFromJson', () => {
  it('parses a valid respond decision', () => {
    const raw = JSON.stringify([{ type: 'respond', content: 'Hello!' }]);
    const decisions = parseDecisionsFromJson(raw, 'test-provider');
    expect(decisions).toHaveLength(1);
    expect(decisions[0].type).toBe('respond');
    if (decisions[0].type === 'respond') {
      expect(decisions[0].content).toBe('Hello!');
    }
  });

  it('parses multiple decisions of different types', () => {
    const raw = JSON.stringify([
      { type: 'respond', content: 'Starting...' },
      { type: 'tool', toolId: 'web_search', args: { query: 'test' } },
      { type: 'finalize_run' },
    ]);
    const decisions = parseDecisionsFromJson(raw, 'test-provider');
    expect(decisions).toHaveLength(3);
    expect(decisions[0].type).toBe('respond');
    expect(decisions[1].type).toBe('tool');
    expect(decisions[2].type).toBe('finalize_run');
  });

  it('throws ProviderError with invalid_response for invalid JSON', () => {
    expect(() => parseDecisionsFromJson('not json', 'test-provider')).toThrow(ProviderError);
    try {
      parseDecisionsFromJson('not json', 'test-provider');
    } catch (e) {
      expect((e as ProviderError).code).toBe('invalid_response');
    }
  });

  it('throws ProviderError for non-array JSON', () => {
    expect(() => parseDecisionsFromJson('{"type":"respond"}', 'test-provider')).toThrow(ProviderError);
    try {
      parseDecisionsFromJson('{"type":"respond"}', 'test-provider');
    } catch (e) {
      expect((e as ProviderError).code).toBe('invalid_response');
    }
  });

  it('throws ProviderError for unknown decision type', () => {
    const raw = JSON.stringify([{ type: 'fly_to_moon', destination: 'mars' }]);
    expect(() => parseDecisionsFromJson(raw, 'test-provider')).toThrow(ProviderError);
    try {
      parseDecisionsFromJson(raw, 'test-provider');
    } catch (e) {
      expect((e as ProviderError).code).toBe('invalid_response');
    }
  });

  it('throws ProviderError for missing required fields', () => {
    const raw = JSON.stringify([{ type: 'respond' }]); // missing content
    expect(() => parseDecisionsFromJson(raw, 'test-provider')).toThrow(ProviderError);
  });

  it('parses all 12 decision types correctly', () => {
    const raw = JSON.stringify([
      { type: 'respond', content: 'hi' },
      { type: 'tool', toolId: 'calc', args: {} },
      { type: 'skill', skillId: 'sum', args: {} },
      { type: 'self_modify_document', documentType: 'agent_profile', patch: {} },
      { type: 'memory_write', category: 'episodic', content: 'note', metadata: {} },
      { type: 'conversation_compact' },
      { type: 'marketplace_search', query: 'search', filters: null },
      { type: 'skill_install', marketplaceSkillId: 'ms-1' },
      { type: 'skill_generate_local', description: 'desc', constraints: [] },
      { type: 'skill_update_local', skillId: 's-1', changes: {} },
      { type: 'request_approval', action: 'delete', reason: 'dangerous', options: ['yes', 'no'] },
      { type: 'finalize_run' },
    ]);
    const decisions = parseDecisionsFromJson(raw, 'test-provider');
    expect(decisions).toHaveLength(12);
  });
});
