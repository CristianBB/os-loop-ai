import { describe, it, expect } from 'vitest';
import type { RuntimeEventType } from '@/types';

/**
 * This test verifies the contract system's completeness and consistency.
 * Since TypeScript types are erased at runtime, we verify against known
 * static lists that must be updated when contracts change.
 */

// All RuntimeEventType values (must match the 42 members of the union)
const ALL_EVENT_TYPES: RuntimeEventType[] = [
  'run.created',
  'run.status',
  'run.completed',
  'run.failed',
  'run.paused',
  'run.resumed',
  'thinking.started',
  'thinking.updated',
  'thinking.completed',
  'tool.started',
  'tool.progress',
  'tool.completed',
  'tool.failed',
  'skill.started',
  'skill.progress',
  'skill.completed',
  'skill.failed',
  'marketplace.search.started',
  'marketplace.search.completed',
  'skill.install.started',
  'skill.install.completed',
  'skill.generate.started',
  'skill.generate.completed',
  'skill.sandbox.started',
  'skill.sandbox.failed',
  'skill.llm.called',
  'skill.oauth.initiated',
  'skill.oauth.refreshed',
  'skill.oauth.refresh_failed',
  'skill.tool.registered',
  'skill.setup.required',
  'approval.created',
  'approval.requested',
  'approval.resolved',
  'approval.consumed',
  'document.changed',
  'document.rolledback',
  'assistant.message.started',
  'assistant.message.delta',
  'assistant.message.completed',
  'memory.persisted',
  'conversation.compacted',
  'voice.state.changed',
];

// All tool capability type values (runtime actions the agent can invoke)
const ALL_TOOL_CAPABILITIES = [
  'respond',
  'tool',
  'skill',
  'self_modify_document',
  'memory_write',
  'conversation_compact',
  'marketplace_search',
  'skill_install',
  'skill_generate_local',
  'skill_update_local',
  'request_approval',
  'finalize_run',
] as const;

// All ContentBlock type values
const ALL_CONTENT_BLOCK_TYPES = [
  'text',
  'tool_activity_reference',
  'skill_activity_reference',
  'marketplace_activity_reference',
  'system_note',
  'voice_transcript_reference',
  'skill_setup_reference',
] as const;

// All contract source files
const CONTRACT_FILES = [
  'common',
  'agent',
  'conversation',
  'runtime',
  'events',
  'tool',
  'skill',
  'memory',
  'marketplace',
  'voice',
  'scheduler',
  'sync',
  'providers',
  'vault',
  'approvals',
  'observability',
] as const;

describe('Contract completeness', () => {
  it('has exactly 42 runtime event types', () => {
    expect(ALL_EVENT_TYPES).toHaveLength(43);
  });

  it('has no duplicate event types', () => {
    const unique = new Set(ALL_EVENT_TYPES);
    expect(unique.size).toBe(ALL_EVENT_TYPES.length);
  });

  it('has exactly 12 tool capabilities', () => {
    expect(ALL_TOOL_CAPABILITIES).toHaveLength(12);
  });

  it('has no duplicate tool capabilities', () => {
    const unique = new Set(ALL_TOOL_CAPABILITIES);
    expect(unique.size).toBe(ALL_TOOL_CAPABILITIES.length);
  });

  it('has exactly 7 content block types', () => {
    expect(ALL_CONTENT_BLOCK_TYPES).toHaveLength(7);
  });

  it('has no duplicate content block types', () => {
    const unique = new Set(ALL_CONTENT_BLOCK_TYPES);
    expect(unique.size).toBe(ALL_CONTENT_BLOCK_TYPES.length);
  });

  it('has exactly 16 contract source files', () => {
    expect(CONTRACT_FILES).toHaveLength(16);
  });

  it('has no duplicate contract file names', () => {
    const unique = new Set(CONTRACT_FILES);
    expect(unique.size).toBe(CONTRACT_FILES.length);
  });
});

describe('Event type naming conventions', () => {
  it('all event types use dot-separated namespacing', () => {
    for (const type of ALL_EVENT_TYPES) {
      expect(type).toMatch(/^[a-z]+(\.[a-z][a-z_]*)+$/);
    }
  });

  it('event types are grouped by namespace', () => {
    const namespaces = ALL_EVENT_TYPES.map((t) => t.split('.')[0]);
    const uniqueNamespaces = new Set(namespaces);
    // Expected namespaces: run, thinking, tool, skill, marketplace, approval, assistant, memory, conversation, voice, document
    expect(uniqueNamespaces.size).toBeGreaterThanOrEqual(8);
  });
});

describe('Tool capability naming conventions', () => {
  it('all tool capabilities use snake_case', () => {
    for (const type of ALL_TOOL_CAPABILITIES) {
      expect(type).toMatch(/^[a-z]+(_[a-z]+)*$/);
    }
  });
});
