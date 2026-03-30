// See also: workspace-run-recovery.ts for WorkspaceRun equivalent,
// run-resume-service.ts for approval-based run resumption.

import type {
  IsoDateString,
  UUIDv7,
  RunStatus,
  RunCheckpoint,
  ConversationMessage,
  ApprovalRequest,
  RecoverabilityClassification,
  CheckpointPhase,
} from '@/types';
import type {
  ConversationMessageRepository,
  AgentRunRepository,
  RunCheckpointRepository,
  ApprovalRequestRepository,
} from '@/lib/db/repositories/interfaces';

export interface InterruptedRunDetail {
  runId: UUIDv7;
  sessionId: UUIDv7;
  originalStatus: RunStatus;
  hasCheckpoint: boolean;
  checkpointPhase: string | null;
  classification: RecoverabilityClassification;
  lastUserMessagePreview: string | null;
  interruptedAt: IsoDateString;
  toolCallsExecuted: number;
}

export interface RecoverySummary {
  interruptedMessages: number;
  failedMessages: number;
  interruptedRuns: InterruptedRunDetail[];
}

// --- Checkpoint consistency validation ---

export function validateCheckpointConsistency(
  checkpoint: RunCheckpoint,
): { valid: boolean; reason?: string } {
  if (checkpoint.phase === 'pre_llm_call') {
    if (checkpoint.pendingToolCalls.length > 0) {
      return { valid: false, reason: 'pre_llm_call checkpoint must have empty pendingToolCalls' };
    }
    if (checkpoint.completedToolResults.length > 0) {
      return { valid: false, reason: 'pre_llm_call checkpoint must have empty completedToolResults' };
    }
  }

  if (checkpoint.phase === 'post_tool_result') {
    const pendingIds = new Set(checkpoint.pendingToolCalls.map((tc) => tc.id));
    for (const result of checkpoint.completedToolResults) {
      if (!pendingIds.has(result.callId)) {
        return {
          valid: false,
          reason: `completedToolResult callId "${result.callId}" not found in pendingToolCalls`,
        };
      }
    }
    if (checkpoint.completedToolResults.length > checkpoint.pendingToolCalls.length) {
      return {
        valid: false,
        reason: 'completedToolResults count exceeds pendingToolCalls count',
      };
    }
  }

  return { valid: true };
}

// --- Checkpoint validation for safe resume ---

const SAFE_RESUME_PHASES: ReadonlySet<CheckpointPhase> = new Set([
  'pre_llm_call',
  'post_tool_result',
]);

export function isCheckpointValidForResume(checkpoint: RunCheckpoint): boolean {
  if (!SAFE_RESUME_PHASES.has(checkpoint.phase)) return false;
  if (!checkpoint.systemPrompt || checkpoint.systemPrompt.length === 0) return false;
  if (!checkpoint.accumulatedRunMessages || checkpoint.accumulatedRunMessages.length === 0) return false;
  const consistency = validateCheckpointConsistency(checkpoint);
  if (!consistency.valid) return false;
  return true;
}

// --- Extract last user message text from a ConversationMessage ---

function extractUserMessageText(msg: ConversationMessage): string | null {
  for (const block of msg.contentBlocks) {
    if (block.type === 'text' && typeof (block as { text?: string }).text === 'string') {
      return (block as { text: string }).text;
    }
  }
  return null;
}

// --- Public classifier ---

export function classifyInterruptedRun(
  originalStatus: RunStatus,
  latestCheckpoint: RunCheckpoint | null,
  lastUserMessage: ConversationMessage | null,
  pendingApproval: ApprovalRequest | null,
): RecoverabilityClassification {
  // 1. Blocked on approval? Includes unconsumed 'approved' state (crash between resolve and consume)
  if (originalStatus === 'waiting_approval' && pendingApproval &&
      (pendingApproval.status === 'pending' || pendingApproval.status === 'approved')) {
    return { kind: 'blocked_on_approval', approvalRequestId: pendingApproval.id };
  }

  // 2. Resumable from checkpoint?
  if (latestCheckpoint && isCheckpointValidForResume(latestCheckpoint)) {
    return {
      kind: 'resumable',
      checkpointId: latestCheckpoint.id,
      checkpointPhase: latestCheckpoint.phase,
      iteration: latestCheckpoint.iteration,
    };
  }

  // 3. Retryable from last user message?
  // If checkpoint exists but was not valid for resume, attach downgrade metadata
  const downgradedFromCheckpoint = latestCheckpoint && !isCheckpointValidForResume(latestCheckpoint)
    ? { checkpointId: latestCheckpoint.id, unsafePhase: latestCheckpoint.phase }
    : undefined;

  if (lastUserMessage) {
    const text = extractUserMessageText(lastUserMessage);
    if (text) {
      return {
        kind: 'retryable',
        lastUserMessageText: text,
        lastUserMessageId: lastUserMessage.id,
        downgradedFromCheckpoint,
      };
    }
  }

  // 4. Unrecoverable
  return {
    kind: 'unrecoverable',
    reason: 'No checkpoint and no user message found',
  };
}

function hasTextContent(contentBlocks: Array<{ type: string; text?: string }>): boolean {
  return contentBlocks.some(
    (block) => block.type === 'text' && typeof block.text === 'string' && block.text.length > 0,
  );
}

export async function recoverOrphanedState(
  messageRepo: ConversationMessageRepository,
  runRepo: AgentRunRepository,
  tsGen: () => IsoDateString,
  checkpointRepo?: RunCheckpointRepository,
  approvalRequestRepo?: ApprovalRequestRepository,
  resumeRunFn?: (approvalRequestId: UUIDv7) => Promise<{ success: boolean; error?: string }>,
  resumeFromCheckpointFn?: (runId: UUIDv7, checkpointId: UUIDv7) => Promise<{ success: boolean; error?: string }>,
): Promise<RecoverySummary> {
  const summary: RecoverySummary = {
    interruptedMessages: 0,
    failedMessages: 0,
    interruptedRuns: [],
  };

  const now = tsGen();

  // Recover streaming messages
  const streamingMessages = await messageRepo.getByStatus('streaming');
  for (const msg of streamingMessages) {
    if (hasTextContent(msg.contentBlocks as Array<{ type: string; text?: string }>)) {
      await messageRepo.put({
        ...msg,
        status: 'interrupted',
        contentBlocks: [
          ...msg.contentBlocks,
          {
            type: 'system_note' as const,
            note: 'This response was interrupted by a page reload.',
            severity: 'warning' as const,
          },
        ],
        updatedAt: now,
      });
      summary.interruptedMessages++;
    } else {
      await messageRepo.put({
        ...msg,
        status: 'failed',
        updatedAt: now,
      });
      summary.failedMessages++;
    }
  }

  // Recover pending messages
  const pendingMessages = await messageRepo.getByStatus('pending');
  for (const msg of pendingMessages) {
    await messageRepo.put({
      ...msg,
      status: 'failed',
      updatedAt: now,
    });
    summary.failedMessages++;
  }

  // Helper: build enriched detail for an interrupted run
  async function buildInterruptedDetail(
    runId: UUIDv7,
    sessionId: UUIDv7,
    originalStatus: RunStatus,
    toolCallsExecuted: number,
  ): Promise<InterruptedRunDetail> {
    let latestCheckpoint: RunCheckpoint | null = null;
    if (checkpointRepo) {
      latestCheckpoint = (await checkpointRepo.getLatestByRunId(runId)) ?? null;
    }

    // Find last user message for this session
    const sessionMessages = await messageRepo.getBySessionId(sessionId);
    const userMessages = sessionMessages.filter((m) => m.role === 'user');
    const lastUserMessage = userMessages.length > 0 ? userMessages[userMessages.length - 1] : null;

    // Check for pending or unconsumed approved approval
    let pendingApproval: ApprovalRequest | null = null;
    if (approvalRequestRepo) {
      const approvals = await approvalRequestRepo.getByRunId(runId);
      pendingApproval = approvals.find((a) => a.status === 'pending' || a.status === 'approved') ?? null;
    }

    const classification = classifyInterruptedRun(
      originalStatus,
      latestCheckpoint,
      lastUserMessage,
      pendingApproval,
    );

    const lastUserText = lastUserMessage ? extractUserMessageText(lastUserMessage) : null;

    return {
      runId,
      sessionId,
      originalStatus,
      hasCheckpoint: latestCheckpoint !== null,
      checkpointPhase: latestCheckpoint?.phase ?? null,
      classification,
      lastUserMessagePreview: lastUserText ? lastUserText.slice(0, 120) : null,
      interruptedAt: now,
      toolCallsExecuted,
    };
  }

  // Recover running agent runs — mark as 'interrupted' (not 'failed')
  const runningRuns = await runRepo.getByStatus('running');
  for (const run of runningRuns) {
    await runRepo.put({
      ...run,
      status: 'interrupted',
      error: 'Run interrupted by page reload',
      completedAt: now,
    });

    summary.interruptedRuns.push(
      await buildInterruptedDetail(run.id, run.sessionId, 'running', run.toolCallsExecuted),
    );
  }

  // Recover runs stuck in 'waiting_tool' — mark as interrupted
  const waitingToolRuns = await runRepo.getByStatus('waiting_tool');
  for (const run of waitingToolRuns) {
    await runRepo.put({
      ...run,
      status: 'interrupted',
      error: 'Run interrupted while waiting tool',
      completedAt: now,
    });

    summary.interruptedRuns.push(
      await buildInterruptedDetail(run.id, run.sessionId, 'waiting_tool', run.toolCallsExecuted),
    );
  }

  // Attempt checkpoint-based auto-resume for resumable interrupted runs
  if (resumeFromCheckpointFn) {
    const remaining: InterruptedRunDetail[] = [];
    for (const detail of summary.interruptedRuns) {
      if (detail.classification.kind === 'resumable') {
        try {
          const result = await resumeFromCheckpointFn(detail.runId, detail.classification.checkpointId);
          if (result.success) continue; // Auto-resumed; skip surfacing
        } catch {
          // Fall through to surface to user
        }
      }
      remaining.push(detail);
    }
    summary.interruptedRuns = remaining;
  }

  // Handle runs stuck in 'waiting_approval' — do NOT mark as interrupted
  // These runs are still waiting for a user decision; the approval request is intact
  const waitingApprovalRuns = await runRepo.getByStatus('waiting_approval');
  for (const run of waitingApprovalRuns) {
    // Attempt auto-resume for approved (unconsumed) approvals — crash between resolve and consume
    if (approvalRequestRepo && resumeRunFn) {
      const approvals = await approvalRequestRepo.getByRunId(run.id);
      const approvedRequest = approvals.find(a => a.status === 'approved');
      if (approvedRequest) {
        try {
          const result = await resumeRunFn(approvedRequest.id);
          if (result.success) {
            continue; // Auto-resume succeeded; no need to surface to user
          }
        } catch {
          // Fall through to normal classification
        }
      }
    }

    summary.interruptedRuns.push(
      await buildInterruptedDetail(run.id, run.sessionId, 'waiting_approval', run.toolCallsExecuted),
    );
  }

  // Recover queued runs — mark as failed (they never started execution)
  const queuedRuns = await runRepo.getByStatus('queued');
  for (const run of queuedRuns) {
    await runRepo.put({
      ...run,
      status: 'failed',
      error: 'Run interrupted before execution started',
      completedAt: now,
    });
    summary.interruptedRuns.push(
      await buildInterruptedDetail(run.id, run.sessionId, 'queued', 0),
    );
  }

  // Surface failed runs that have resume_failed approvals — offer retry path
  if (approvalRequestRepo) {
    const resumeFailedApprovals = await approvalRequestRepo.getByStatus('resume_failed');
    for (const approval of resumeFailedApprovals) {
      const run = await runRepo.get(approval.runId);
      if (!run || run.status !== 'failed') continue;
      if (summary.interruptedRuns.some(d => d.runId === run.id)) continue;
      summary.interruptedRuns.push(
        await buildInterruptedDetail(run.id, run.sessionId, 'failed', run.toolCallsExecuted),
      );
    }
  }

  return summary;
}
