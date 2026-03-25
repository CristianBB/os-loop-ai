import type {
  UUIDv7,
  IsoDateString,
  AgentRun,
} from '@/types';
import type {
  AgentRunRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface RunResumeServiceDeps {
  runRepo: AgentRunRepository;
  approvalRequestRepo: ApprovalRequestRepository;
  approvalDecisionRepo: ApprovalDecisionRepository;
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
  const { runRepo, approvalRequestRepo, eventBus, idGen, tsGen } = deps;

  // Find the approval request
  const request = await approvalRequestRepo.get(approvalRequestId);
  if (!request) {
    return { success: false, error: `Approval request ${approvalRequestId} not found` };
  }

  // Check request is resolved
  if (request.status === 'pending') {
    return { success: false, error: `Approval request ${approvalRequestId} is still pending` };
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
    // Mark run as failed
    const updated: AgentRun = {
      ...run,
      status: 'failed',
      error: 'Approval request was cancelled',
      completedAt: now,
    };
    await runRepo.put(updated);
  } else if (request.status === 'denied') {
    // Mark run as completed (denied action is skipped gracefully)
    const updated: AgentRun = {
      ...run,
      status: 'completed',
      completedAt: now,
    };
    await runRepo.put(updated);
  } else if (request.status === 'approved') {
    // Mark run as completed for now
    // In a full implementation, this would re-enter the runtime loop
    // with the gated tool call via executeRun(deps, ...)
    const updated: AgentRun = {
      ...run,
      status: 'completed',
      completedAt: now,
    };
    await runRepo.put(updated);
  }

  // Emit run.resumed event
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
}
