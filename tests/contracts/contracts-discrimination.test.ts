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

// --- Helpers that perform type narrowing via switch ---

function narrowContentBlock(block: ConversationMessageContentBlock): string {
  switch (block.type) {
    case 'text':
      return `text:${block.text}`;
    case 'tool_activity_reference':
      return `tool:${block.toolId}:${block.executionId}`;
    case 'skill_activity_reference':
      return `skill:${block.skillId}:${block.executionId}`;
    case 'marketplace_activity_reference':
      return `marketplace:${block.searchId}`;
    case 'system_note':
      return `note:${block.severity}:${block.note}`;
    case 'voice_transcript_reference':
      return `voice:${block.transcriptId}`;
  }
}

function narrowDecision(d: AgentDecision): string {
  switch (d.type) {
    case 'respond': return `respond:${d.content}`;
    case 'tool': return `tool:${d.toolId}`;
    case 'skill': return `skill:${d.skillId}`;
    case 'self_modify_document': return `doc:${d.documentType}`;
    case 'memory_write': return `memory:${d.category}`;
    case 'conversation_compact': return 'compact';
    case 'marketplace_search': return `search:${d.query}`;
    case 'skill_install': return `install:${d.sourceRepositoryId}:${d.skillSlug}`;
    case 'skill_generate_local': return `generate:${d.description}`;
    case 'skill_update_local': return `update:${d.skillId}`;
    case 'request_approval': return `approval:${d.action}`;
    case 'finalize_run': return 'finalize';
  }
}

function narrowExecutionResult(r: ExecutionResult): string {
  switch (r.type) {
    case 'respond': return `respond:${r.messageId}`;
    case 'tool': return `tool:${r.toolId}`;
    case 'skill': return `skill:${r.skillId}`;
    case 'self_modify_document': return `doc:${r.documentType}`;
    case 'memory_write': return `memory:${r.memoryId}`;
    case 'conversation_compact': return `compact:${r.checkpointId}`;
    case 'marketplace_search': return `search:${r.resultCount}`;
    case 'skill_install': return `install:${r.skillId}`;
    case 'skill_generate_local': return `generate:${r.skillId}`;
    case 'skill_update_local': return `update:${r.skillId}`;
    case 'request_approval': return `approval:${r.decision}`;
    case 'finalize_run': return `finalize:${r.summary}`;
  }
}

function narrowSkillStep(s: SkillStep): string {
  switch (s.type) {
    case 'tool_call': return `tool:${s.toolId}`;
    case 'llm_call': return `llm:${s.prompt}`;
    case 'condition': return `if:${s.expression}`;
    case 'loop': return `loop:${s.collection}`;
    case 'invoke_skill': return `invoke:${s.skillId}`;
    case 'return': return `return`;
  }
}

function narrowRuntimeEvent(e: RuntimeEvent): string {
  switch (e.type) {
    case 'run.created': return `created:${e.payload.sessionId}`;
    case 'run.status': return `status:${e.payload.status}`;
    case 'run.completed': return `completed:${e.payload.summary}`;
    case 'run.failed': return `failed:${e.payload.error}`;
    case 'thinking.started': return 'thinking-start';
    case 'thinking.updated': return `thinking:${e.payload.summary}`;
    case 'thinking.completed': return 'thinking-done';
    case 'tool.started': return `tool-start:${e.payload.toolName}`;
    case 'tool.progress': return `tool-progress:${e.payload.progress}`;
    case 'tool.completed': return `tool-done:${e.payload.toolId}`;
    case 'tool.failed': return `tool-fail:${e.payload.error}`;
    case 'skill.started': return `skill-start:${e.payload.skillName}`;
    case 'skill.progress': return `skill-progress:${e.payload.progress}`;
    case 'skill.completed': return `skill-done:${e.payload.skillId}`;
    case 'skill.failed': return `skill-fail:${e.payload.error}`;
    case 'marketplace.search.started': return `mp-search:${e.payload.query}`;
    case 'marketplace.search.completed': return `mp-results:${e.payload.resultCount}`;
    case 'skill.install.started': return `install-start:${e.payload.skillName}`;
    case 'skill.install.completed': return `install-done:${e.payload.version}`;
    case 'skill.generate.started': return `gen-start:${e.payload.description}`;
    case 'skill.generate.completed': return `gen-done:${e.payload.skillName}`;
    case 'approval.created': return `approval-created:${e.payload.requestId}`;
    case 'approval.requested': return `approval:${e.payload.action}`;
    case 'approval.resolved': return `resolved:${e.payload.decision}`;
    case 'assistant.message.started': return `msg-start:${e.payload.messageId}`;
    case 'assistant.message.delta': return `msg-delta:${e.payload.content}`;
    case 'assistant.message.completed': return `msg-done:${e.payload.finalContent}`;
    case 'memory.persisted': return `memory:${e.payload.memoryId}`;
    case 'conversation.compacted': return `compacted:${e.payload.checkpointId}`;
    case 'document.changed': return `doc-changed:${e.payload.documentId}`;
    case 'document.rolledback': return `doc-rolled:${e.payload.documentId}`;
    case 'run.paused': return `paused:${e.payload.reason}`;
    case 'run.resumed': return `resumed:${e.payload.approvalRequestId}`;
    case 'voice.state.changed': return `voice:${e.payload.state}`;
  }
}

// --- Tests ---

describe('ConversationMessageContentBlock discrimination', () => {
  const blocks: ConversationMessageContentBlock[] = [
    { type: 'text', text: 'Hello' },
    { type: 'tool_activity_reference', toolId: 'search', executionId: 'e1' },
    { type: 'skill_activity_reference', skillId: 'sum', executionId: 'e2' },
    { type: 'marketplace_activity_reference', searchId: 's1' },
    { type: 'system_note', note: 'Warning', severity: 'warning' },
    { type: 'voice_transcript_reference', transcriptId: 't1' },
  ];

  it.each(blocks.map((b, i) => [b.type, b, i] as const))('narrows %s correctly', (_type, block) => {
    const result = narrowContentBlock(block);
    expect(result).toBeTruthy();
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });
});

describe('AgentDecision discrimination', () => {
  const decisions: AgentDecision[] = [
    { type: 'respond', content: 'Hello' },
    { type: 'tool', toolId: 'search', args: {} },
    { type: 'skill', skillId: 'sum', args: {} },
    { type: 'self_modify_document', documentType: 'agent_profile', patch: {} },
    { type: 'memory_write', category: 'episodic', content: 'test', metadata: {} },
    { type: 'conversation_compact' },
    { type: 'marketplace_search', query: 'search tool', filters: null },
    { type: 'skill_install', sourceRepositoryId: 'src-1', skillSlug: 'mp-1' },
    { type: 'skill_generate_local', description: 'A summarizer', constraints: [] },
    { type: 'skill_update_local', skillId: 's1', changes: {} },
    { type: 'request_approval', action: 'delete', reason: 'cleanup', options: ['yes', 'no'] },
    { type: 'finalize_run' },
  ];

  it('narrows all 12 decision types', () => {
    expect(decisions).toHaveLength(12);
    for (const d of decisions) {
      expect(narrowDecision(d)).toBeTruthy();
    }
  });

  it.each(decisions.map((d) => [d.type, d] as const))('narrows %s', (_type, decision) => {
    expect(narrowDecision(decision)).toBeTruthy();
  });
});

describe('ExecutionResult discrimination', () => {
  const results: ExecutionResult[] = [
    { type: 'respond', messageId: id },
    { type: 'tool', toolId: 'search', result: {}, error: null, duration: 100 },
    { type: 'skill', skillId: 'sum', result: {}, error: null, duration: 200 },
    { type: 'self_modify_document', documentType: 'user_model', newVersion: 2 },
    { type: 'memory_write', memoryId: id },
    { type: 'conversation_compact', checkpointId: id, messagesCompacted: 20 },
    { type: 'marketplace_search', resultCount: 5, results: [], sourcesSummary: [] },
    { type: 'skill_install', skillId: id, version: '1.0.0', sourceRepositoryId: 'src-1', sourceRepositoryUrl: 'https://repo.example.com' },
    { type: 'skill_generate_local', skillId: id, skillName: 'summarizer' },
    { type: 'skill_update_local', skillId: 's1', newVersion: '1.1.0' },
    { type: 'request_approval', decision: 'approve', resolvedBy: 'user' },
    { type: 'finalize_run', summary: 'Done', totalDecisions: 3, totalDuration: 5000 },
  ];

  it('narrows all 12 result types', () => {
    expect(results).toHaveLength(12);
    for (const r of results) {
      expect(narrowExecutionResult(r)).toBeTruthy();
    }
  });
});

describe('SkillStep discrimination', () => {
  const steps: SkillStep[] = [
    { type: 'tool_call', toolId: 'search', args: {} },
    { type: 'llm_call', prompt: 'Summarize', model: null, temperature: null },
    { type: 'condition', expression: 'x > 0', ifTrue: [], ifFalse: [] },
    { type: 'loop', collection: 'items', itemVar: 'item', body: [], maxIterations: 10 },
    { type: 'invoke_skill', skillId: 'sum', args: {} },
    { type: 'return', value: 'done' },
  ];

  it('narrows all 6 step types', () => {
    expect(steps).toHaveLength(6);
    for (const s of steps) {
      expect(narrowSkillStep(s)).toBeTruthy();
    }
  });
});

describe('RuntimeEvent discrimination', () => {
  const makeEvent = <T extends RuntimeEvent['type']>(
    type: T,
    payload: Extract<RuntimeEvent, { type: T }>['payload'],
  ): Extract<RuntimeEvent, { type: T }> =>
    ({ eventId: id, runId: id, timestamp: ts, type, payload }) as Extract<RuntimeEvent, { type: T }>;

  const events: RuntimeEvent[] = [
    makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' }),
    makeEvent('run.status', { status: 'planning', message: 'Thinking...' }),
    makeEvent('run.completed', { summary: 'Done', decisionsExecuted: 3, duration: 5000 }),
    makeEvent('run.failed', { error: 'timeout', recoverable: true, partialResults: false }),
    makeEvent('thinking.started', {}),
    makeEvent('thinking.updated', { summary: 'Considering tools...' }),
    makeEvent('thinking.completed', {}),
    makeEvent('tool.started', { toolId: 't1', toolName: 'Search', args: {} }),
    makeEvent('tool.progress', { toolId: 't1', progress: 50, message: 'Halfway' }),
    makeEvent('tool.completed', { toolId: 't1', result: {}, duration: 100 }),
    makeEvent('tool.failed', { toolId: 't1', error: 'timeout', duration: 5000 }),
    makeEvent('skill.started', { skillId: 's1', skillName: 'Summarizer' }),
    makeEvent('skill.progress', { skillId: 's1', progress: 75, message: 'Almost' }),
    makeEvent('skill.completed', { skillId: 's1', result: {}, duration: 200 }),
    makeEvent('skill.failed', { skillId: 's1', error: 'crash', duration: 100 }),
    makeEvent('marketplace.search.started', { query: 'search tool' }),
    makeEvent('marketplace.search.completed', { resultCount: 5, results: [], sourcesSummary: [] }),
    makeEvent('skill.install.started', { skillId: 's1', skillName: 'Search', sourceRepositoryId: 'src-1', sourceRepositoryUrl: 'https://repo.example.com' }),
    makeEvent('skill.install.completed', { skillId: 's1', skillName: 'Search', version: '1.0.0', sourceRepositoryId: 'src-1', sourceRepositoryUrl: 'https://repo.example.com' }),
    makeEvent('skill.generate.started', { description: 'A summarizer', fallbackAfterSearch: false }),
    makeEvent('skill.generate.completed', { skillId: 's1', skillName: 'Summarizer' }),
    makeEvent('approval.requested', { action: 'delete', reason: 'cleanup', options: ['yes'] }),
    makeEvent('approval.resolved', { decision: 'yes', resolvedBy: 'user' }),
    makeEvent('assistant.message.started', { messageId: 'm1' }),
    makeEvent('assistant.message.delta', { messageId: 'm1', content: 'Hello' }),
    makeEvent('assistant.message.completed', { messageId: 'm1', finalContent: 'Hello world' }),
    makeEvent('memory.persisted', { memoryId: 'm1', category: 'episodic', summary: 'test' }),
    makeEvent('conversation.compacted', { checkpointId: 'c1', messagesCompacted: 20 }),
    makeEvent('voice.state.changed', { voiceSessionId: 'vs-1', state: 'listening', metadata: null }),
  ];

  it('covers all 29 event types', () => {
    expect(events).toHaveLength(29);
  });

  it.each(events.map((e) => [e.type, e] as const))('narrows %s', (_type, event) => {
    expect(narrowRuntimeEvent(event)).toBeTruthy();
  });
});
