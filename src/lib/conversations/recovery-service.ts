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

// --- Checkpoint validation for safe resume ---

const SAFE_RESUME_PHASES: ReadonlySet<CheckpointPhase> = new Set([
  'pre_llm_call',
  'post_tool_result',
]);

function isCheckpointValidForResume(checkpoint: RunCheckpoint): boolean {
  if (!SAFE_RESUME_PHASES.has(checkpoint.phase)) return false;
  if (!checkpoint.systemPrompt || checkpoint.systemPrompt.length === 0) return false;
  if (!checkpoint.accumulatedRunMessages || checkpoint.accumulatedRunMessages.length === 0) return false;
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
  // 1. Blocked on approval?
  if (originalStatus === 'waiting_approval' && pendingApproval && pendingApproval.status === 'pending') {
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
  if (lastUserMessage) {
    const text = extractUserMessageText(lastUserMessage);
    if (text) {
      return {
        kind: 'retryable',
        lastUserMessageText: text,
        lastUserMessageId: lastUserMessage.id,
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

    // Check for pending approval
    let pendingApproval: ApprovalRequest | null = null;
    if (approvalRequestRepo) {
      const approvals = await approvalRequestRepo.getByRunId(runId);
      pendingApproval = approvals.find((a) => a.status === 'pending') ?? null;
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

  // Handle runs stuck in 'waiting_approval' — do NOT mark as interrupted
  // These runs are still waiting for a user decision; the approval request is intact
  const waitingApprovalRuns = await runRepo.getByStatus('waiting_approval');
  for (const run of waitingApprovalRuns) {
    summary.interruptedRuns.push(
      await buildInterruptedDetail(run.id, run.sessionId, 'waiting_approval', run.toolCallsExecuted),
    );
  }

  return summary;
}
