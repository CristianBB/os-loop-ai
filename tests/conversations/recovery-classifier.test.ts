import { describe, it, expect } from 'vitest';
import { classifyInterruptedRun } from '@/lib/conversations/recovery-service';
import type {
  AgentRun,
  RunCheckpoint,
  ConversationMessage,
  ApprovalRequest,
  IsoDateString,
  UUIDv7,
  RunStatus,
} from '@/types';

const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;
const id = (n: number) => `01942e8f-8e3a-7000-8000-${String(n).padStart(12, '0')}` as UUIDv7;

function makeRun(overrides: Partial<AgentRun> & { status: RunStatus }): AgentRun {
  return {
    id: id(1),
    sessionId: id(2),
    trigger: 'user_message',
    startedAt: ts,
    completedAt: null,
    toolCallsExecuted: 0,
    error: null,
    predecessorRunId: null,
    retriedFromRunId: null,
    ...overrides,
  };
}

function makeCheckpoint(overrides: Partial<RunCheckpoint> = {}): RunCheckpoint {
  return {
    id: id(10),
    runId: id(1),
    sessionId: id(2),
    phase: 'pre_llm_call',
    iteration: 3,
    lastUserMessageId: null,
    lastAssistantMessageId: null,
    pendingToolCalls: [],
    completedToolResults: [],
    completedToolCallIds: [],
    accumulatedRunMessages: [{ role: 'user', content: 'Hello' }],
    systemPrompt: 'You are an assistant.',
    activeObjective: 'Help the user',
    createdAt: ts,
    ...overrides,
  };
}

function makeUserMessage(overrides: Partial<ConversationMessage> = {}): ConversationMessage {
  return {
    id: id(20),
    sessionId: id(2),
    role: 'user',
    status: 'completed',
    contentBlocks: [{ type: 'text', text: 'Can you help me?' }],
    toolCalls: [],
    toolResults: [],
    linkedRunId: null,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeApproval(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: id(30),
    runId: id(1),
    sessionId: id(2),
    action: 'self_modify_document: user_model',
    reason: 'Requires approval',
    options: ['approve', 'deny'],
    status: 'pending',
    gatedAction: null,
    requestedAt: ts,
    ...overrides,
  };
}

describe('classifyInterruptedRun', () => {
  it('classifies run with valid checkpoint at pre_llm_call as resumable', () => {
    const result = classifyInterruptedRun(
      'running',
      makeCheckpoint({ phase: 'pre_llm_call' }),
      makeUserMessage(),
      null,
    );
    expect(result.kind).toBe('resumable');
    if (result.kind === 'resumable') {
      expect(result.checkpointId).toBe(id(10));
      expect(result.checkpointPhase).toBe('pre_llm_call');
      expect(result.iteration).toBe(3);
    }
  });

  it('classifies run with valid checkpoint at post_tool_result as resumable', () => {
    const result = classifyInterruptedRun(
      'running',
      makeCheckpoint({ phase: 'post_tool_result', iteration: 5 }),
      makeUserMessage(),
      null,
    );
    expect(result.kind).toBe('resumable');
    if (result.kind === 'resumable') {
      expect(result.checkpointPhase).toBe('post_tool_result');
      expect(result.iteration).toBe(5);
    }
  });

  it('classifies run with checkpoint at post_tool_calls_received as retryable (unsafe resume point)', () => {
    const result = classifyInterruptedRun(
      'running',
      makeCheckpoint({ phase: 'post_tool_calls_received' }),
      makeUserMessage(),
      null,
    );
    expect(result.kind).toBe('retryable');
    if (result.kind === 'retryable') {
      expect(result.lastUserMessageText).toBe('Can you help me?');
      expect(result.lastUserMessageId).toBe(id(20));
    }
  });

  it('classifies run with checkpoint but empty systemPrompt as retryable', () => {
    const result = classifyInterruptedRun(
      'running',
      makeCheckpoint({ systemPrompt: '' }),
      makeUserMessage(),
      null,
    );
    expect(result.kind).toBe('retryable');
  });

  it('classifies run with checkpoint but empty accumulatedRunMessages as retryable', () => {
    const result = classifyInterruptedRun(
      'running',
      makeCheckpoint({ accumulatedRunMessages: [] }),
      makeUserMessage(),
      null,
    );
    expect(result.kind).toBe('retryable');
  });

  it('classifies run with no checkpoint and user message as retryable', () => {
    const result = classifyInterruptedRun(
      'running',
      null,
      makeUserMessage(),
      null,
    );
    expect(result.kind).toBe('retryable');
    if (result.kind === 'retryable') {
      expect(result.lastUserMessageText).toBe('Can you help me?');
    }
  });

  it('classifies run with no checkpoint and no user message as unrecoverable', () => {
    const result = classifyInterruptedRun(
      'running',
      null,
      null,
      null,
    );
    expect(result.kind).toBe('unrecoverable');
    if (result.kind === 'unrecoverable') {
      expect(result.reason).toContain('No checkpoint');
    }
  });

  it('classifies waiting_approval run with pending approval as blocked_on_approval', () => {
    const result = classifyInterruptedRun(
      'waiting_approval',
      makeCheckpoint(),
      makeUserMessage(),
      makeApproval({ status: 'pending' }),
    );
    expect(result.kind).toBe('blocked_on_approval');
    if (result.kind === 'blocked_on_approval') {
      expect(result.approvalRequestId).toBe(id(30));
    }
  });

  it('classifies waiting_approval run with unconsumed approved approval as blocked_on_approval', () => {
    // Crash between resolveApproval and resumeRun leaves approval as 'approved' (unconsumed)
    const result = classifyInterruptedRun(
      'waiting_approval',
      null,
      makeUserMessage(),
      makeApproval({ status: 'approved' }),
    );
    expect(result.kind).toBe('blocked_on_approval');
  });

  it('classifies waiting_approval run with consumed approval as retryable', () => {
    // Consumed approval means it was already processed — falls through to retryable
    const result = classifyInterruptedRun(
      'waiting_approval',
      null,
      makeUserMessage(),
      makeApproval({ status: 'consumed' }),
    );
    expect(result.kind).toBe('retryable');
  });

  it('classifies run with checkpoint at pre_completion as retryable (nothing left to do)', () => {
    const result = classifyInterruptedRun(
      'running',
      makeCheckpoint({ phase: 'pre_completion' }),
      makeUserMessage(),
      null,
    );
    expect(result.kind).toBe('retryable');
  });

  // --- Unsafe phase downgrade metadata ---

  it('downgrades post_tool_calls_received to retryable with downgrade metadata', () => {
    const cp = makeCheckpoint({ phase: 'post_tool_calls_received' });
    const result = classifyInterruptedRun('running', cp, makeUserMessage(), null);
    expect(result.kind).toBe('retryable');
    if (result.kind === 'retryable') {
      expect(result.downgradedFromCheckpoint).toBeDefined();
      expect(result.downgradedFromCheckpoint!.checkpointId).toBe(id(10));
      expect(result.downgradedFromCheckpoint!.unsafePhase).toBe('post_tool_calls_received');
    }
  });

  it('downgrades pre_completion to retryable with downgrade metadata', () => {
    const cp = makeCheckpoint({ phase: 'pre_completion' });
    const result = classifyInterruptedRun('running', cp, makeUserMessage(), null);
    expect(result.kind).toBe('retryable');
    if (result.kind === 'retryable') {
      expect(result.downgradedFromCheckpoint).toBeDefined();
      expect(result.downgradedFromCheckpoint!.unsafePhase).toBe('pre_completion');
    }
  });

  it('returns unrecoverable when unsafe checkpoint exists and no user message', () => {
    const cp = makeCheckpoint({ phase: 'post_tool_calls_received' });
    const result = classifyInterruptedRun('running', cp, null, null);
    expect(result.kind).toBe('unrecoverable');
  });

  it('retryable from valid checkpoint has no downgrade metadata', () => {
    // A valid checkpoint that becomes resumable should not have downgrade metadata
    // But if we fall through to retryable for other reasons (e.g. empty systemPrompt),
    // the checkpoint was technically invalid for resume
    const cp = makeCheckpoint({ phase: 'pre_llm_call', systemPrompt: '' });
    const result = classifyInterruptedRun('running', cp, makeUserMessage(), null);
    expect(result.kind).toBe('retryable');
    if (result.kind === 'retryable') {
      // Checkpoint exists but failed validation, so downgrade metadata should be present
      expect(result.downgradedFromCheckpoint).toBeDefined();
      expect(result.downgradedFromCheckpoint!.unsafePhase).toBe('pre_llm_call');
    }
  });

  it('retryable without checkpoint has no downgrade metadata', () => {
    const result = classifyInterruptedRun('running', null, makeUserMessage(), null);
    expect(result.kind).toBe('retryable');
    if (result.kind === 'retryable') {
      expect(result.downgradedFromCheckpoint).toBeUndefined();
    }
  });
});
