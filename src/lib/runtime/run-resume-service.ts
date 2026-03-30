// See also: recovery-service.ts for AgentRun post-reload recovery,
// workspace-run-recovery.ts for WorkspaceRun post-reload recovery.

import type {
  UUIDv7,
  IsoDateString,
  AgentRun,
} from '@/types';
import type {
  AgentRunRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
  RunCheckpointRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunRuntimeManager } from './run-runtime-manager';

export interface RunResumeServiceDeps {
  runRepo: AgentRunRepository;
  approvalRequestRepo: ApprovalRequestRepository;
  approvalDecisionRepo: ApprovalDecisionRepository;
  checkpointRepo: RunCheckpointRepository;
  runRuntimeManager: RunRuntimeManager;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface ResumeResult {
  success: boolean;
  error?: string;
}

export async function resumeRun(
  deps: RunResumeServiceDeps,
  approvalRequestId: UUIDv7,
): Promise<ResumeResult> {
  const { runRepo, approvalRequestRepo, checkpointRepo, runRuntimeManager, eventBus, idGen, tsGen } = deps;

  // Find the approval request
  const request = await approvalRequestRepo.get(approvalRequestId);
  if (!request) {
    return { success: false, error: `Approval request ${approvalRequestId} not found` };
  }

  // Check request is resolved
  if (request.status === 'pending') {
    return { success: false, error: `Approval request ${approvalRequestId} is still pending` };
  }

  // Idempotency: already consumed or resume_failed — no-op
  if (request.status === 'consumed' || request.status === 'resume_failed') {
    return { success: true };
  }

  // Find the run
  const run = await runRepo.get(request.runId);
  if (!run) {
    return { success: false, error: `Run ${request.runId} not found` };
  }

  // Check run is paused/waiting_approval
  if (run.status !== 'waiting_approval') {
    return { success: false, error: `Run ${request.runId} is not waiting for approval (status: ${run.status})` };
  }

  // Handle based on decision
  const now = tsGen();

  if (request.status === 'cancelled') {
    const updated: AgentRun = {
      ...run,
      status: 'failed',
      error: 'Approval request was cancelled',
      completedAt: now,
    };
    await runRepo.put(updated);

    await approvalRequestRepo.put({ ...request, status: 'consumed' });

    emitApprovalConsumed(deps, run.id, approvalRequestId, 'cancelled', true);

    eventBus.emit({
      eventId: idGen(),
      runId: run.id,
      timestamp: now,
      type: 'run.failed',
      payload: {
        error: 'Approval request was cancelled',
        recoverable: false,
        partialResults: run.toolCallsExecuted > 0,
      },
    });

    return { success: true };
  }

  if (request.status === 'denied') {
    // Resume with denial feedback so the agent can respond to the user
    const checkpoint = await checkpointRepo.getLatestByRunId(run.id);
    if (!checkpoint) {
      // Fallback: no checkpoint available — complete the run silently
      const updated: AgentRun = { ...run, status: 'completed', completedAt: now };
      await runRepo.put(updated);
      await approvalRequestRepo.put({ ...request, status: 'consumed' });
      emitApprovalConsumed(deps, run.id, approvalRequestId, 'denied', true);
      eventBus.emit({
        eventId: idGen(), runId: run.id, timestamp: now,
        type: 'run.completed',
        payload: { summary: 'Tool execution denied by user', toolCallsExecuted: run.toolCallsExecuted, duration: 0 },
      });
      return { success: true };
    }

    // Mark original run as interrupted — a successor will resume with the denial result
    const updated: AgentRun = { ...run, status: 'interrupted', error: 'Superseded by denial-resumed run', completedAt: now };
    await runRepo.put(updated);

    const deniedIds = new Set(checkpoint.pendingToolCalls.map((tc) => tc.id));

    try {
      await runRuntimeManager.resumeRun(
        run.sessionId, run.id, checkpoint.id, 'approval_response',
        undefined, deniedIds,
      );
      await approvalRequestRepo.put({ ...request, status: 'consumed' });
      emitApprovalConsumed(deps, run.id, approvalRequestId, 'denied', true);
      eventBus.emit({
        eventId: idGen(), runId: run.id, timestamp: now,
        type: 'run.resumed', payload: { runId: run.id, approvalRequestId },
      });
      return { success: true };
    } catch (err) {
      const failedRun: AgentRun = {
        ...run, status: 'failed',
        error: `Denial resume failed: ${err instanceof Error ? err.message : String(err)}`,
        completedAt: now,
      };
      await runRepo.put(failedRun);
      await approvalRequestRepo.put({ ...request, status: 'resume_failed' });
      emitApprovalConsumed(deps, run.id, approvalRequestId, 'denied', false, err instanceof Error ? err.message : String(err));
      return { success: false, error: `Denial resume failed: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  if (request.status === 'approved') {
    // Find the latest checkpoint for this run to resume from
    const checkpoint = await checkpointRepo.getLatestByRunId(run.id);
    if (!checkpoint) {
      const errorMsg = `No checkpoint found for run ${run.id}`;
      await approvalRequestRepo.put({ ...request, status: 'resume_failed' });
      await runRepo.put({ ...run, status: 'failed', error: errorMsg, completedAt: now });
      emitApprovalConsumed(deps, run.id, approvalRequestId, 'approved', false, errorMsg);
      eventBus.emit({
        eventId: idGen(),
        runId: run.id,
        timestamp: now,
        type: 'run.failed',
        payload: { error: errorMsg, recoverable: true, partialResults: run.toolCallsExecuted > 0 },
      });
      return { success: false, error: errorMsg };
    }

    if (checkpoint.phase !== 'post_tool_calls_received' || checkpoint.pendingToolCalls.length === 0) {
      const errorMsg = `Checkpoint phase ${checkpoint.phase} is not suitable for approval re-entry`;
      await approvalRequestRepo.put({ ...request, status: 'resume_failed' });
      await runRepo.put({ ...run, status: 'failed', error: errorMsg, completedAt: now });
      emitApprovalConsumed(deps, run.id, approvalRequestId, 'approved', false, errorMsg);
      eventBus.emit({
        eventId: idGen(),
        runId: run.id,
        timestamp: now,
        type: 'run.failed',
        payload: { error: errorMsg, recoverable: true, partialResults: run.toolCallsExecuted > 0 },
      });
      return { success: false, error: errorMsg };
    }

    // Mark original run as interrupted since a successor run will take over
    const updated: AgentRun = {
      ...run,
      status: 'interrupted',
      error: 'Superseded by approval-resumed run',
      completedAt: now,
    };
    await runRepo.put(updated);

    // Collect tool call IDs that were already approved to bypass re-gating
    const bypassIds = new Set(checkpoint.pendingToolCalls.map(tc => tc.id));

    try {
      // Delegate to the RunRuntimeManager to create a successor run from the checkpoint
      await runRuntimeManager.resumeRun(
        run.sessionId,
        run.id,
        checkpoint.id,
        'approval_response',
        bypassIds,
      );

      // Transition approval to consumed
      await approvalRequestRepo.put({ ...request, status: 'consumed' });

      emitApprovalConsumed(deps, run.id, approvalRequestId, 'approved', true);

      // Emit run.resumed for the predecessor run
      eventBus.emit({
        eventId: idGen(),
        runId: run.id,
        timestamp: now,
        type: 'run.resumed',
        payload: {
          runId: run.id,
          approvalRequestId,
        },
      });

      return { success: true };
    } catch (err) {
      // Resume failed — mark run as failed (not interrupted, since no successor took over)
      const failedRun: AgentRun = {
        ...run,
        status: 'failed',
        error: `Approval resume failed: ${err instanceof Error ? err.message : String(err)}`,
        completedAt: now,
      };
      await runRepo.put(failedRun);

      await approvalRequestRepo.put({ ...request, status: 'resume_failed' });

      emitApprovalConsumed(
        deps,
        run.id,
        approvalRequestId,
        'approved',
        false,
        err instanceof Error ? err.message : String(err),
      );

      return {
        success: false,
        error: `Resume failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  return { success: false, error: `Unexpected approval status: ${request.status}` };
}

export async function resumeRunFromCheckpoint(
  deps: RunResumeServiceDeps,
  interruptedRunId: UUIDv7,
  checkpointId: UUIDv7,
): Promise<ResumeResult> {
  const { runRepo, checkpointRepo, runRuntimeManager, eventBus, idGen, tsGen } = deps;
  const now = tsGen();

  const run = await runRepo.get(interruptedRunId);
  if (!run) {
    return { success: false, error: `Run ${interruptedRunId} not found` };
  }

  if (run.status !== 'interrupted') {
    return { success: false, error: `Run ${interruptedRunId} is not interrupted (status: ${run.status})` };
  }

  const checkpoint = await checkpointRepo.get(checkpointId);
  if (!checkpoint) {
    return { success: false, error: `Checkpoint ${checkpointId} not found` };
  }

  // Import inline to avoid circular deps at module level
  const { isCheckpointValidForResume } = await import('@/lib/conversations/recovery-service');
  if (!isCheckpointValidForResume(checkpoint)) {
    return { success: false, error: `Checkpoint ${checkpointId} is not valid for resume` };
  }

  // Mark original run as superseded
  const updated: AgentRun = {
    ...run,
    status: 'interrupted',
    error: 'Superseded by recovery-resumed run',
    completedAt: now,
  };
  await runRepo.put(updated);

  try {
    await runRuntimeManager.resumeRun(
      run.sessionId,
      run.id,
      checkpoint.id,
      'recovery',
      undefined,
    );

    eventBus.emit({
      eventId: idGen(),
      runId: run.id,
      timestamp: now,
      type: 'run.resumed',
      payload: {
        runId: run.id,
        checkpointId: checkpoint.id,
      },
    });

    return { success: true };
  } catch (err) {
    const failedRun: AgentRun = {
      ...run,
      status: 'failed',
      error: `Recovery resume failed: ${err instanceof Error ? err.message : String(err)}`,
      completedAt: now,
    };
    await runRepo.put(failedRun);

    return {
      success: false,
      error: `Resume failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function emitApprovalConsumed(
  deps: RunResumeServiceDeps,
  runId: UUIDv7,
  requestId: UUIDv7,
  decision: 'approved' | 'denied' | 'cancelled',
  success: boolean,
  error?: string,
): void {
  deps.eventBus.emit({
    eventId: deps.idGen(),
    runId,
    timestamp: deps.tsGen(),
    type: 'approval.consumed',
    payload: { requestId, runId, decision, success, error },
  });
}
