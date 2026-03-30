import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieConversationSessionRepository,
  DexieConversationMessageRepository,
} from '@/lib/db/repositories/conversation.repository';
import { DexieAgentRunRepository } from '@/lib/db/repositories/runtime.repository';
import { DexieRunCheckpointRepository } from '@/lib/db/repositories/run-checkpoint.repository';
import { DexieApprovalRequestRepository } from '@/lib/db/repositories/approval.repository';
import { createSession } from '@/lib/conversations/session-service';
import {
  createStreamingMessage,
  startStreaming,
  appendChunk,
  persistUserMessage,
} from '@/lib/conversations/message-service';
import { recoverOrphanedState } from '@/lib/conversations/recovery-service';
import type { IsoDateString, UUIDv7, AgentRun, RunCheckpoint, ApprovalRequest } from '@/types';

describe('recovery-service', () => {
  let db: AppDatabase;
  let sessionRepo: DexieConversationSessionRepository;
  let messageRepo: DexieConversationMessageRepository;
  let runRepo: DexieAgentRunRepository;

  const agentId = makeId(100);
  let idCounter = 0;
  const idGen = (): UUIDv7 => makeId(++idCounter);
  const tsGen = (): IsoDateString => ts;
  const tsGen2 = (): IsoDateString => ts2;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    sessionRepo = new DexieConversationSessionRepository(db.conversationSessions);
    messageRepo = new DexieConversationMessageRepository(db.conversationMessages);
    runRepo = new DexieAgentRunRepository(db.agentRuns);
    idCounter = 0;
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('transitions streaming message with text content to interrupted with system_note', async () => {
    const session = await createSession(sessionRepo, agentId, idGen, tsGen);
    const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
    await startStreaming(messageRepo, msg.id, tsGen);
    await appendChunk(messageRepo, msg.id, 'Partial response...', tsGen);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2);

    expect(summary.interruptedMessages).toBe(1);
    expect(summary.failedMessages).toBe(0);
    expect(summary.interruptedRuns).toHaveLength(0);

    const recovered = await messageRepo.get(msg.id);
    expect(recovered!.status).toBe('interrupted');
    expect(recovered!.updatedAt).toBe(ts2);

    // Original text block is preserved
    const textBlock = recovered!.contentBlocks.find((b) => b.type === 'text');
    expect(textBlock).toBeDefined();
    expect(textBlock!.type === 'text' && textBlock!.text).toBe('Partial response...');

    // System note appended
    const noteBlock = recovered!.contentBlocks.find((b) => b.type === 'system_note');
    expect(noteBlock).toBeDefined();
    expect(noteBlock!.type === 'system_note' && noteBlock!.severity).toBe('warning');
    expect(noteBlock!.type === 'system_note' && noteBlock!.note).toBe(
      'This response was interrupted by a page reload.',
    );
  });

  it('transitions streaming message without content to failed', async () => {
    const session = await createSession(sessionRepo, agentId, idGen, tsGen);
    const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
    await startStreaming(messageRepo, msg.id, tsGen);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2);

    expect(summary.interruptedMessages).toBe(0);
    expect(summary.failedMessages).toBe(1);

    const recovered = await messageRepo.get(msg.id);
    expect(recovered!.status).toBe('failed');
  });

  it('transitions pending message to failed', async () => {
    const session = await createSession(sessionRepo, agentId, idGen, tsGen);
    const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
    // message stays in 'pending' status (startStreaming never called)

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2);

    expect(summary.failedMessages).toBe(1);

    const recovered = await messageRepo.get(msg.id);
    expect(recovered!.status).toBe('failed');
    expect(recovered!.updatedAt).toBe(ts2);
  });

  it('transitions running AgentRun to interrupted with error message', async () => {
    const runId = idGen();
    const run: AgentRun = {
      id: runId,
      sessionId: makeId(200),
      trigger: 'user_message',
      status: 'running',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 0,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2);

    expect(summary.interruptedRuns).toHaveLength(1);
    expect(summary.interruptedRuns[0].runId).toBe(runId);

    const recovered = await runRepo.get(runId);
    expect(recovered!.status).toBe('interrupted');
    expect(recovered!.error).toBe('Run interrupted by page reload');
    expect(recovered!.completedAt).toBe(ts2);
  });

  it('returns all zeros when nothing to recover', async () => {
    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen);

    expect(summary.interruptedMessages).toBe(0);
    expect(summary.failedMessages).toBe(0);
    expect(summary.interruptedRuns).toHaveLength(0);
  });

  it('does not touch completed or failed messages', async () => {
    const session = await createSession(sessionRepo, agentId, idGen, tsGen);

    // A completed user message
    const userMsg = await persistUserMessage(
      messageRepo, sessionRepo, session.id,
      [{ type: 'text', text: 'Hello' }], idGen, tsGen,
    );

    // A completed streaming message
    const assistantMsg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
    await startStreaming(messageRepo, assistantMsg.id, tsGen);
    await appendChunk(messageRepo, assistantMsg.id, 'Full response', tsGen);
    // Manually finalize via repo.put
    const finalized = await messageRepo.get(assistantMsg.id);
    await messageRepo.put({ ...finalized!, status: 'completed' });

    // A failed message
    const failedMsg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
    await startStreaming(messageRepo, failedMsg.id, tsGen);
    const failedRecord = await messageRepo.get(failedMsg.id);
    await messageRepo.put({ ...failedRecord!, status: 'failed' });

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2);

    expect(summary.interruptedMessages).toBe(0);
    expect(summary.failedMessages).toBe(0);
    expect(summary.interruptedRuns).toHaveLength(0);

    // Verify none were modified
    const user = await messageRepo.get(userMsg.id);
    expect(user!.status).toBe('completed');
    expect(user!.updatedAt).toBe(ts); // unchanged

    const assistant = await messageRepo.get(assistantMsg.id);
    expect(assistant!.status).toBe('completed');

    const failed = await messageRepo.get(failedMsg.id);
    expect(failed!.status).toBe('failed');
  });

  it('recovers multiple orphaned records in one call', async () => {
    const session = await createSession(sessionRepo, agentId, idGen, tsGen);

    // Two streaming messages with content
    const msg1 = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
    await startStreaming(messageRepo, msg1.id, tsGen);
    await appendChunk(messageRepo, msg1.id, 'Partial 1', tsGen);

    const msg2 = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
    await startStreaming(messageRepo, msg2.id, tsGen);
    await appendChunk(messageRepo, msg2.id, 'Partial 2', tsGen);

    // One pending message
    const msg3 = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);

    // Two running agent runs
    await runRepo.put({
      id: idGen(),
      sessionId: session.id,
      trigger: 'user_message',
      status: 'running',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 0,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    });
    await runRepo.put({
      id: idGen(),
      sessionId: session.id,
      trigger: 'user_message',
      status: 'running',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 0,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    });

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2);

    expect(summary.interruptedMessages).toBe(2);
    expect(summary.failedMessages).toBe(1);
    expect(summary.interruptedRuns).toHaveLength(2);

    expect((await messageRepo.get(msg1.id))!.status).toBe('interrupted');
    expect((await messageRepo.get(msg2.id))!.status).toBe('interrupted');
    expect((await messageRepo.get(msg3.id))!.status).toBe('failed');
  });

  it('does NOT mark waiting_approval runs as interrupted', async () => {
    const approvalRequestRepo = new DexieApprovalRequestRepository(db.approvalRequests);
    const runId = idGen();
    const sessionId = makeId(200);
    const run: AgentRun = {
      id: runId,
      sessionId,
      trigger: 'user_message',
      status: 'waiting_approval',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 2,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const approval: ApprovalRequest = {
      id: idGen(),
      runId,
      sessionId,
      action: 'delete file',
      reason: 'Policy',
      options: ['approve', 'deny'],
      status: 'pending',
      gatedAction: null,
      requestedAt: ts,
    };
    await approvalRequestRepo.put(approval);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2, undefined, approvalRequestRepo);

    // Run should NOT be marked as interrupted
    const recovered = await runRepo.get(runId);
    expect(recovered!.status).toBe('waiting_approval');

    // But should appear in interruptedRuns with blocked_on_approval classification
    expect(summary.interruptedRuns).toHaveLength(1);
    expect(summary.interruptedRuns[0].classification.kind).toBe('blocked_on_approval');
    expect(summary.interruptedRuns[0].originalStatus).toBe('waiting_approval');
  });

  it('classifies waiting_approval with unconsumed approved approval as blocked_on_approval when no resumeRunFn', async () => {
    const approvalRequestRepo = new DexieApprovalRequestRepository(db.approvalRequests);
    const runId = idGen();
    const sessionId = makeId(201);
    const run: AgentRun = {
      id: runId,
      sessionId,
      trigger: 'user_message',
      status: 'waiting_approval',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 2,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const approval: ApprovalRequest = {
      id: idGen(),
      runId,
      sessionId,
      action: 'delete file',
      reason: 'Policy',
      options: ['approve', 'deny'],
      status: 'approved',
      gatedAction: null,
      requestedAt: ts,
    };
    await approvalRequestRepo.put(approval);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2, undefined, approvalRequestRepo);

    // Run preserved as waiting_approval
    const recovered = await runRepo.get(runId);
    expect(recovered!.status).toBe('waiting_approval');

    // Classified as blocked_on_approval (no resumeRunFn provided)
    expect(summary.interruptedRuns).toHaveLength(1);
    expect(summary.interruptedRuns[0].classification.kind).toBe('blocked_on_approval');
  });

  it('auto-resumes approved unconsumed approval when resumeRunFn provided', async () => {
    const approvalRequestRepo = new DexieApprovalRequestRepository(db.approvalRequests);
    const runId = idGen();
    const sessionId = makeId(203);
    const run: AgentRun = {
      id: runId,
      sessionId,
      trigger: 'user_message',
      status: 'waiting_approval',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 2,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const approval: ApprovalRequest = {
      id: idGen(),
      runId,
      sessionId,
      action: 'delete file',
      reason: 'Policy',
      options: ['approve', 'deny'],
      status: 'approved',
      gatedAction: null,
      requestedAt: ts,
    };
    await approvalRequestRepo.put(approval);

    let resumeCalled = false;
    const resumeRunFn = async (_id: UUIDv7) => {
      resumeCalled = true;
      return { success: true };
    };

    const summary = await recoverOrphanedState(
      messageRepo, runRepo, tsGen2, undefined, approvalRequestRepo, resumeRunFn,
    );

    expect(resumeCalled).toBe(true);
    // Auto-resume succeeded — run should NOT appear in interruptedRuns
    expect(summary.interruptedRuns).toHaveLength(0);
  });

  it('falls through to classification when auto-resume fails', async () => {
    const approvalRequestRepo = new DexieApprovalRequestRepository(db.approvalRequests);
    const runId = idGen();
    const sessionId = makeId(204);
    const run: AgentRun = {
      id: runId,
      sessionId,
      trigger: 'user_message',
      status: 'waiting_approval',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 2,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const approval: ApprovalRequest = {
      id: idGen(),
      runId,
      sessionId,
      action: 'delete file',
      reason: 'Policy',
      options: ['approve', 'deny'],
      status: 'approved',
      gatedAction: null,
      requestedAt: ts,
    };
    await approvalRequestRepo.put(approval);

    const resumeRunFn = async (_id: UUIDv7) => {
      return { success: false, error: 'No checkpoint' };
    };

    const summary = await recoverOrphanedState(
      messageRepo, runRepo, tsGen2, undefined, approvalRequestRepo, resumeRunFn,
    );

    // Auto-resume failed — run should still appear in interruptedRuns
    expect(summary.interruptedRuns).toHaveLength(1);
    expect(summary.interruptedRuns[0].classification.kind).toBe('blocked_on_approval');
  });

  it('classifies waiting_approval with resume_failed approval as resumable if checkpoint valid', async () => {
    const approvalRequestRepo = new DexieApprovalRequestRepository(db.approvalRequests);
    const checkpointRepo = new DexieRunCheckpointRepository(db.runCheckpoints);
    const runId = idGen();
    const sessionId = makeId(202);
    const run: AgentRun = {
      id: runId,
      sessionId,
      trigger: 'user_message',
      status: 'waiting_approval',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 2,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const approval: ApprovalRequest = {
      id: idGen(),
      runId,
      sessionId,
      action: 'delete file',
      reason: 'Policy',
      options: ['approve', 'deny'],
      status: 'resume_failed',
      gatedAction: null,
      requestedAt: ts,
    };
    await approvalRequestRepo.put(approval);

    const checkpoint: RunCheckpoint = {
      id: idGen(),
      runId,
      sessionId,
      phase: 'post_tool_result',
      iteration: 1,
      lastUserMessageId: null,
      lastAssistantMessageId: null,
      pendingToolCalls: [],
      completedToolResults: [],
      completedToolCallIds: [],
      accumulatedRunMessages: [{ role: 'user', content: 'test' }],
      systemPrompt: 'system',
      activeObjective: 'obj',
      createdAt: ts,
    };
    await checkpointRepo.put(checkpoint);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2, checkpointRepo, approvalRequestRepo);

    // resume_failed approval is NOT pending/approved, so falls through to resumable check
    expect(summary.interruptedRuns).toHaveLength(1);
    expect(summary.interruptedRuns[0].classification.kind).toBe('resumable');
  });

  it('includes failed runs with resume_failed approvals as retryable', async () => {
    const approvalRequestRepo = new DexieApprovalRequestRepository(db.approvalRequests);
    const session = await createSession(sessionRepo, agentId, idGen, tsGen);

    // Create a user message so it's retryable
    await persistUserMessage(
      messageRepo, sessionRepo, session.id,
      [{ type: 'text', text: 'Run the analysis' }], idGen, tsGen,
    );

    const runId = idGen();
    const run: AgentRun = {
      id: runId,
      sessionId: session.id,
      trigger: 'user_message',
      status: 'failed',
      startedAt: ts,
      completedAt: ts,
      toolCallsExecuted: 1,
      error: 'No checkpoint found for run',
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const approval: ApprovalRequest = {
      id: idGen(),
      runId,
      sessionId: session.id,
      action: 'delete file',
      reason: 'Policy',
      options: ['approve', 'deny'],
      status: 'resume_failed',
      gatedAction: null,
      requestedAt: ts,
    };
    await approvalRequestRepo.put(approval);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2, undefined, approvalRequestRepo);

    expect(summary.interruptedRuns).toHaveLength(1);
    expect(summary.interruptedRuns[0].runId).toBe(runId);
    expect(summary.interruptedRuns[0].classification.kind).toBe('retryable');
  });

  it('returns enriched InterruptedRunDetail with classification and preview', async () => {
    const checkpointRepo = new DexieRunCheckpointRepository(db.runCheckpoints);
    const session = await createSession(sessionRepo, agentId, idGen, tsGen);

    // Create a user message
    await persistUserMessage(
      messageRepo, sessionRepo, session.id,
      [{ type: 'text', text: 'Please analyze the data for me' }], idGen, tsGen,
    );

    // Create a running run with checkpoint
    const runId = idGen();
    const run: AgentRun = {
      id: runId,
      sessionId: session.id,
      trigger: 'user_message',
      status: 'running',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 3,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const checkpoint: RunCheckpoint = {
      id: idGen(),
      runId,
      sessionId: session.id,
      phase: 'post_tool_result',
      iteration: 2,
      lastUserMessageId: null,
      lastAssistantMessageId: null,
      pendingToolCalls: [],
      completedToolResults: [],
      completedToolCallIds: [],
      accumulatedRunMessages: [{ role: 'user', content: 'Please analyze' }],
      systemPrompt: 'You are an AI assistant.',
      activeObjective: 'Analyze data',
      createdAt: ts,
    };
    await checkpointRepo.put(checkpoint);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2, checkpointRepo);

    expect(summary.interruptedRuns).toHaveLength(1);
    const detail = summary.interruptedRuns[0];
    expect(detail.originalStatus).toBe('running');
    expect(detail.hasCheckpoint).toBe(true);
    expect(detail.checkpointPhase).toBe('post_tool_result');
    expect(detail.classification.kind).toBe('resumable');
    expect(detail.lastUserMessagePreview).toBe('Please analyze the data for me');
    expect(detail.toolCallsExecuted).toBe(3);
    expect(detail.interruptedAt).toBe(ts2);
  });

  it('recovers queued AgentRun as failed with appropriate error', async () => {
    const runId = idGen();
    const run: AgentRun = {
      id: runId,
      sessionId: makeId(200),
      trigger: 'user_message',
      status: 'queued',
      startedAt: ts,
      completedAt: null,
      toolCallsExecuted: 0,
      error: null,
      predecessorRunId: null,
      retriedFromRunId: null,
    };
    await runRepo.put(run);

    const summary = await recoverOrphanedState(messageRepo, runRepo, tsGen2);

    expect(summary.interruptedRuns).toHaveLength(1);
    expect(summary.interruptedRuns[0].runId).toBe(runId);
    expect(summary.interruptedRuns[0].originalStatus).toBe('queued');

    const recovered = await runRepo.get(runId);
    expect(recovered!.status).toBe('failed');
    expect(recovered!.error).toBe('Run interrupted before execution started');
    expect(recovered!.completedAt).toBe(ts2);
  });
});
