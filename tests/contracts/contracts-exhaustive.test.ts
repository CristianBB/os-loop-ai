import { describe, it, expect } from 'vitest';
import type {
  IsoDateString,
  UUIDv7,
  ConversationMessageContentBlock,
  RuntimeEvent,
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
    case 'skill_setup_reference': return 'skill_setup_ref';
    default: return assertNever(block);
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
    case 'skill.sandbox.started': return 'skill.sandbox.started';
    case 'skill.sandbox.failed': return 'skill.sandbox.failed';
    case 'skill.llm.called': return 'skill.llm.called';
    case 'skill.oauth.initiated': return 'skill.oauth.initiated';
    case 'skill.oauth.refreshed': return 'skill.oauth.refreshed';
    case 'skill.oauth.refresh_failed': return 'skill.oauth.refresh_failed';
    case 'skill.tool.registered': return 'skill.tool.registered';
    case 'skill.setup.required': return 'skill.setup.required';
    case 'run.paused': return 'run.paused';
    case 'run.resumed': return 'run.resumed';
    case 'run.interrupted': return 'run.interrupted';
    case 'run.cancelled': return 'run.cancelled';
    case 'run.checkpoint': return 'run.checkpoint';
    case 'approval.created': return 'approval.created';
    case 'approval.requested': return 'approval.requested';
    case 'approval.resolved': return 'approval.resolved';
    case 'approval.consumed': return 'approval.consumed';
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
    { type: 'skill_setup_reference', skillId: 's', skillName: 'Gmail', requiredBindings: [{ name: 'Client ID', scope: 'google_client_id', description: 'OAuth client ID', required: true }] },
  ];

  it('handles all 7 variants without throwing', () => {
    for (const block of blocks) {
      expect(() => handleContentBlock(block)).not.toThrow();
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
    makeEvent('run.completed', { summary: '', toolCallsExecuted: 0, duration: 0 }),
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
    makeEvent('skill.sandbox.started', { skillId: '', skillName: '', isolation: 'standard' }),
    makeEvent('skill.sandbox.failed', { skillId: '', error: '' }),
    makeEvent('skill.llm.called', { skillId: '', purposeId: '', tokensUsed: { prompt: 0, completion: 0 } }),
    makeEvent('skill.oauth.initiated', { skillId: '', providerId: '' }),
    makeEvent('skill.tool.registered', { skillId: '', toolName: '' }),
    makeEvent('skill.setup.required', { skillId: '', skillName: '', requiredBindings: [] }),
    makeEvent('run.paused', { runId: '', reason: '' }),
    makeEvent('run.resumed', { runId: '', approvalRequestId: '' }),
    makeEvent('approval.created', { requestId: '', runId: '', action: '', reason: '' }),
    makeEvent('approval.requested', { requestId: '', action: '', reason: '', options: [] }),
    makeEvent('approval.resolved', { decision: 'approved', resolvedBy: 'user' }),
    makeEvent('approval.consumed', { requestId: '', runId: '', decision: 'approved', success: true }),
    makeEvent('document.changed', { changeLogId: '', documentType: '', documentId: '', initiatedBy: 'agent' }),
    makeEvent('document.rolledback', { changeLogId: '', documentType: '', documentId: '' }),
    makeEvent('assistant.message.started', { messageId: '' }),
    makeEvent('assistant.message.delta', { messageId: '', content: '' }),
    makeEvent('assistant.message.completed', { messageId: '', finalContent: '' }),
    makeEvent('memory.persisted', { memoryId: '', category: '', summary: '' }),
    makeEvent('conversation.compacted', { checkpointId: '', messagesCompacted: 0 }),
    makeEvent('voice.state.changed', { voiceSessionId: 'vs-1', state: 'idle', metadata: null }),
  ];

  it('handles all 40 event types without throwing', () => {
    expect(events).toHaveLength(41);
    for (const e of events) {
      expect(() => handleRuntimeEvent(e)).not.toThrow();
    }
  });
});
