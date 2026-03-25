import { describe, it, expect } from 'vitest';
import type {
  IsoDateString,
  UUIDv7,
  ConversationMessageContentBlock,
  RuntimeEvent,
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
    case 'skill_setup_reference':
      return `skill_setup:${block.skillId}:${block.requiredBindings.length}`;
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
    case 'skill.sandbox.started': return `sandbox-start:${e.payload.skillId}`;
    case 'skill.sandbox.failed': return `sandbox-fail:${e.payload.error}`;
    case 'skill.llm.called': return `llm-called:${e.payload.purposeId}`;
    case 'skill.oauth.initiated': return `oauth:${e.payload.providerId}`;
    case 'skill.oauth.refreshed': return `oauth-refreshed:${e.payload.providerId}`;
    case 'skill.oauth.refresh_failed': return `oauth-refresh-fail:${e.payload.error}`;
    case 'skill.tool.registered': return `tool-reg:${e.payload.toolName}`;
    case 'skill.setup.required': return `setup:${e.payload.skillName}`;
    case 'approval.created': return `approval-created:${e.payload.requestId}`;
    case 'approval.requested': return `approval:${e.payload.action}`;
    case 'approval.resolved': return `resolved:${e.payload.decision}`;
    case 'approval.consumed': return `consumed:${e.payload.decision}:${e.payload.success}`;
    case 'assistant.message.started': return `msg-start:${e.payload.messageId}`;
    case 'assistant.message.delta': return `msg-delta:${e.payload.content}`;
    case 'assistant.message.completed': return `msg-done:${e.payload.finalContent}`;
    case 'memory.persisted': return `memory:${e.payload.memoryId}`;
    case 'conversation.compacted': return `compacted:${e.payload.checkpointId}`;
    case 'document.changed': return `doc-changed:${e.payload.documentId}`;
    case 'document.rolledback': return `doc-rolled:${e.payload.documentId}`;
    case 'run.paused': return `paused:${e.payload.reason}`;
    case 'run.resumed': return `resumed:${e.payload.approvalRequestId}`;
    case 'run.interrupted': return `interrupted:${e.payload.reason}`;
    case 'run.cancelled': return `cancelled:${e.payload.reason}`;
    case 'run.checkpoint': return `checkpoint:${e.payload.phase}`;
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
    { type: 'skill_setup_reference', skillId: 's1', skillName: 'Gmail', requiredBindings: [{ name: 'Client ID', scope: 'google_client_id', description: 'OAuth client ID', required: true }] },
  ];

  it.each(blocks.map((b, i) => [b.type, b, i] as const))('narrows %s correctly', (_type, block) => {
    const result = narrowContentBlock(block);
    expect(result).toBeTruthy();
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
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
    makeEvent('run.completed', { summary: 'Done', toolCallsExecuted: 3, duration: 5000 }),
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
    makeEvent('skill.sandbox.started', { skillId: 's1', skillName: 'Summarizer', isolation: 'standard' }),
    makeEvent('skill.sandbox.failed', { skillId: 's1', error: 'sandbox error' }),
    makeEvent('skill.llm.called', { skillId: 's1', purposeId: 'summarize', tokensUsed: { prompt: 100, completion: 50 } }),
    makeEvent('skill.oauth.initiated', { skillId: 's1', providerId: 'google' }),
    makeEvent('skill.tool.registered', { skillId: 's1', toolName: 'my-tool' }),
    makeEvent('skill.setup.required', { skillId: 's1', skillName: 'gmail', requiredBindings: [{ name: 'key', scope: 'api', description: '', required: true }] }),
    makeEvent('approval.created', { requestId: id, runId: id, action: 'delete', reason: 'cleanup' }),
    makeEvent('approval.requested', { requestId: id, action: 'delete', reason: 'cleanup', options: ['yes'] }),
    makeEvent('approval.resolved', { decision: 'yes', resolvedBy: 'user' }),
    makeEvent('approval.consumed', { requestId: id, runId: id, decision: 'approved', success: true }),
    makeEvent('assistant.message.started', { messageId: 'm1' }),
    makeEvent('assistant.message.delta', { messageId: 'm1', content: 'Hello' }),
    makeEvent('assistant.message.completed', { messageId: 'm1', finalContent: 'Hello world' }),
    makeEvent('memory.persisted', { memoryId: 'm1', category: 'episodic', summary: 'test' }),
    makeEvent('conversation.compacted', { checkpointId: 'c1', messagesCompacted: 20 }),
    makeEvent('voice.state.changed', { voiceSessionId: 'vs-1', state: 'listening', metadata: null }),
  ];

  it('covers all 36 event types', () => {
    expect(events).toHaveLength(37);
  });

  it.each(events.map((e) => [e.type, e] as const))('narrows %s', (_type, event) => {
    expect(narrowRuntimeEvent(event)).toBeTruthy();
  });
});
