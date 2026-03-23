import { describe, it, expect } from 'vitest';
import type {
  IsoDateString,
  UUIDv7,
  ConversationMessageContentBlock,
  AgentDecision,
  ExecutionResult,
  RuntimeEvent,
  SkillStep,
} from '@/types';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;

/**
 * If this function is reachable at runtime, a union variant was missed.
 * At compile time, TypeScript will error if the switch is not exhaustive.
 */
function assertNever(x: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(x)}`);
}

// --- Exhaustive handlers ---

function handleContentBlock(block: ConversationMessageContentBlock): string {
  switch (block.type) {
    case 'text': return 'text';
    case 'tool_activity_reference': return 'tool_ref';
    case 'skill_activity_reference': return 'skill_ref';
    case 'marketplace_activity_reference': return 'marketplace_ref';
    case 'system_note': return 'note';
    case 'voice_transcript_reference': return 'voice_ref';
    default: return assertNever(block);
  }
}

function handleDecision(d: AgentDecision): string {
  switch (d.type) {
    case 'respond': return 'respond';
    case 'tool': return 'tool';
    case 'skill': return 'skill';
    case 'self_modify_document': return 'doc';
    case 'memory_write': return 'memory';
    case 'conversation_compact': return 'compact';
    case 'marketplace_search': return 'search';
    case 'skill_install': return 'install';
    case 'skill_generate_local': return 'generate';
    case 'skill_update_local': return 'update';
    case 'request_approval': return 'approval';
    case 'finalize_run': return 'finalize';
    default: return assertNever(d);
  }
}

function handleExecutionResult(r: ExecutionResult): string {
  switch (r.type) {
    case 'respond': return 'respond';
    case 'tool': return 'tool';
    case 'skill': return 'skill';
    case 'self_modify_document': return 'doc';
    case 'memory_write': return 'memory';
    case 'conversation_compact': return 'compact';
    case 'marketplace_search': return 'search';
    case 'skill_install': return 'install';
    case 'skill_generate_local': return 'generate';
    case 'skill_update_local': return 'update';
    case 'request_approval': return 'approval';
    case 'finalize_run': return 'finalize';
    default: return assertNever(r);
  }
}

function handleSkillStep(s: SkillStep): string {
  switch (s.type) {
    case 'tool_call': return 'tool_call';
    case 'llm_call': return 'llm_call';
    case 'condition': return 'condition';
    case 'loop': return 'loop';
    case 'invoke_skill': return 'invoke';
    case 'return': return 'return';
    default: return assertNever(s);
  }
}

function handleRuntimeEvent(e: RuntimeEvent): string {
  switch (e.type) {
    case 'run.created': return 'run.created';
    case 'run.status': return 'run.status';
    case 'run.completed': return 'run.completed';
    case 'run.failed': return 'run.failed';
    case 'thinking.started': return 'thinking.started';
    case 'thinking.updated': return 'thinking.updated';
    case 'thinking.completed': return 'thinking.completed';
    case 'tool.started': return 'tool.started';
    case 'tool.progress': return 'tool.progress';
    case 'tool.completed': return 'tool.completed';
    case 'tool.failed': return 'tool.failed';
    case 'skill.started': return 'skill.started';
    case 'skill.progress': return 'skill.progress';
    case 'skill.completed': return 'skill.completed';
    case 'skill.failed': return 'skill.failed';
    case 'marketplace.search.started': return 'marketplace.search.started';
    case 'marketplace.search.completed': return 'marketplace.search.completed';
    case 'skill.install.started': return 'skill.install.started';
    case 'skill.install.completed': return 'skill.install.completed';
    case 'skill.generate.started': return 'skill.generate.started';
    case 'skill.generate.completed': return 'skill.generate.completed';
    case 'run.paused': return 'run.paused';
    case 'run.resumed': return 'run.resumed';
    case 'approval.created': return 'approval.created';
    case 'approval.requested': return 'approval.requested';
    case 'approval.resolved': return 'approval.resolved';
    case 'assistant.message.started': return 'assistant.message.started';
    case 'assistant.message.delta': return 'assistant.message.delta';
    case 'assistant.message.completed': return 'assistant.message.completed';
    case 'memory.persisted': return 'memory.persisted';
    case 'conversation.compacted': return 'conversation.compacted';
    case 'document.changed': return 'document.changed';
    case 'document.rolledback': return 'document.rolledback';
    case 'voice.state.changed': return 'voice.state.changed';
    default: return assertNever(e);
  }
}

// --- Tests ---

describe('Exhaustive content block handling', () => {
  const blocks: ConversationMessageContentBlock[] = [
    { type: 'text', text: 'hello' },
    { type: 'tool_activity_reference', toolId: 't', executionId: 'e' },
    { type: 'skill_activity_reference', skillId: 's', executionId: 'e' },
    { type: 'marketplace_activity_reference', searchId: 's' },
    { type: 'system_note', note: 'n', severity: 'info' },
    { type: 'voice_transcript_reference', transcriptId: 't' },
  ];

  it('handles all 6 variants without throwing', () => {
    for (const block of blocks) {
      expect(() => handleContentBlock(block)).not.toThrow();
    }
  });
});

describe('Exhaustive decision handling', () => {
  const decisions: AgentDecision[] = [
    { type: 'respond', content: '' },
    { type: 'tool', toolId: '', args: {} },
    { type: 'skill', skillId: '', args: {} },
    { type: 'self_modify_document', documentType: 'agent_profile', patch: {} },
    { type: 'memory_write', category: 'episodic', content: '', metadata: {} },
    { type: 'conversation_compact' },
    { type: 'marketplace_search', query: '', filters: null },
    { type: 'skill_install', sourceRepositoryId: '', skillSlug: '' },
    { type: 'skill_generate_local', description: '', constraints: [] },
    { type: 'skill_update_local', skillId: '', changes: {} },
    { type: 'request_approval', action: '', reason: '', options: [] },
    { type: 'finalize_run' },
  ];

  it('handles all 12 variants without throwing', () => {
    for (const d of decisions) {
      expect(() => handleDecision(d)).not.toThrow();
    }
  });
});

describe('Exhaustive execution result handling', () => {
  const results: ExecutionResult[] = [
    { type: 'respond', messageId: id },
    { type: 'tool', toolId: '', result: null, error: null, duration: 0 },
    { type: 'skill', skillId: '', result: null, error: null, duration: 0 },
    { type: 'self_modify_document', documentType: 'user_model', newVersion: 1 },
    { type: 'memory_write', memoryId: id },
    { type: 'conversation_compact', checkpointId: id, messagesCompacted: 0 },
    { type: 'marketplace_search', resultCount: 0, results: [], sourcesSummary: [] },
    { type: 'skill_install', skillId: id, version: '', sourceRepositoryId: '', sourceRepositoryUrl: '' },
    { type: 'skill_generate_local', skillId: id, skillName: '' },
    { type: 'skill_update_local', skillId: '', newVersion: '' },
    { type: 'request_approval', decision: '', resolvedBy: 'user' },
    { type: 'finalize_run', summary: '', totalDecisions: 0, totalDuration: 0 },
  ];

  it('handles all 12 variants without throwing', () => {
    for (const r of results) {
      expect(() => handleExecutionResult(r)).not.toThrow();
    }
  });
});

describe('Exhaustive skill step handling', () => {
  const steps: SkillStep[] = [
    { type: 'tool_call', toolId: '', args: {} },
    { type: 'llm_call', prompt: '', model: null, temperature: null },
    { type: 'condition', expression: '', ifTrue: [], ifFalse: [] },
    { type: 'loop', collection: '', itemVar: '', body: [], maxIterations: null },
    { type: 'invoke_skill', skillId: '', args: {} },
    { type: 'return', value: null },
  ];

  it('handles all 6 variants without throwing', () => {
    for (const s of steps) {
      expect(() => handleSkillStep(s)).not.toThrow();
    }
  });
});

describe('Exhaustive runtime event handling', () => {
  const makeEvent = <T extends RuntimeEvent['type']>(
    type: T,
    payload: Extract<RuntimeEvent, { type: T }>['payload'],
  ): Extract<RuntimeEvent, { type: T }> =>
    ({ eventId: id, runId: id, timestamp: ts, type, payload }) as Extract<RuntimeEvent, { type: T }>;

  const events: RuntimeEvent[] = [
    makeEvent('run.created', { sessionId: '', trigger: 'user_message' }),
    makeEvent('run.status', { status: '', message: '' }),
    makeEvent('run.completed', { summary: '', decisionsExecuted: 0, duration: 0 }),
    makeEvent('run.failed', { error: '', recoverable: false, partialResults: false }),
    makeEvent('thinking.started', {}),
    makeEvent('thinking.updated', { summary: '' }),
    makeEvent('thinking.completed', {}),
    makeEvent('tool.started', { toolId: '', toolName: '', args: {} }),
    makeEvent('tool.progress', { toolId: '', progress: 0, message: '' }),
    makeEvent('tool.completed', { toolId: '', result: null, duration: 0 }),
    makeEvent('tool.failed', { toolId: '', error: '', duration: 0 }),
    makeEvent('skill.started', { skillId: '', skillName: '' }),
    makeEvent('skill.progress', { skillId: '', progress: 0, message: '' }),
    makeEvent('skill.completed', { skillId: '', result: null, duration: 0 }),
    makeEvent('skill.failed', { skillId: '', error: '', duration: 0 }),
    makeEvent('marketplace.search.started', { query: '' }),
    makeEvent('marketplace.search.completed', { resultCount: 0, results: [], sourcesSummary: [] }),
    makeEvent('skill.install.started', { skillId: '', skillName: '', sourceRepositoryId: '', sourceRepositoryUrl: '' }),
    makeEvent('skill.install.completed', { skillId: '', skillName: '', version: '', sourceRepositoryId: '', sourceRepositoryUrl: '' }),
    makeEvent('skill.generate.started', { description: '', fallbackAfterSearch: false }),
    makeEvent('skill.generate.completed', { skillId: '', skillName: '' }),
    makeEvent('approval.requested', { action: '', reason: '', options: [] }),
    makeEvent('approval.resolved', { decision: '', resolvedBy: 'user' }),
    makeEvent('assistant.message.started', { messageId: '' }),
    makeEvent('assistant.message.delta', { messageId: '', content: '' }),
    makeEvent('assistant.message.completed', { messageId: '', finalContent: '' }),
    makeEvent('memory.persisted', { memoryId: '', category: '', summary: '' }),
    makeEvent('conversation.compacted', { checkpointId: '', messagesCompacted: 0 }),
    makeEvent('voice.state.changed', { voiceSessionId: 'vs-1', state: 'idle', metadata: null }),
  ];

  it('handles all 29 event types without throwing', () => {
    expect(events).toHaveLength(29);
    for (const e of events) {
      expect(() => handleRuntimeEvent(e)).not.toThrow();
    }
  });
});
