import type {
  UUIDv7,
  IsoDateString,
  ApprovalRequest,
  ApprovalDecisionRecord,
  ApprovalResolver,
  ApprovalStatus,
  AgentDecision,
} from '@/types';
import type {
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface ApprovalWorkflowServiceDeps {
  approvalRequestRepo: ApprovalRequestRepository;
  approvalDecisionRepo: ApprovalDecisionRepository;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export async function createApprovalRequest(
  deps: ApprovalWorkflowServiceDeps,
  runId: UUIDv7,
  sessionId: UUIDv7,
  action: string,
  reason: string,
  options: string[],
  gatedDecision: AgentDecision | null,
): Promise<ApprovalRequest> {
  const { approvalRequestRepo, eventBus, idGen, tsGen } = deps;

  const request: ApprovalRequest = {
    id: idGen(),
    runId,
    sessionId,
    action,
    reason,
    options,
    status: 'pending',
    gatedDecision: gatedDecision as unknown as Record<string, unknown> | null,
    requestedAt: tsGen(),
  };

  await approvalRequestRepo.put(request);

  eventBus.emit({
    eventId: idGen(),
    runId,
    timestamp: tsGen(),
    type: 'approval.created',
    payload: {
      requestId: request.id,
      runId,
      action,
      reason,
    },
  });

  return request;
}

export async function resolveApproval(
  deps: ApprovalWorkflowServiceDeps,
  requestId: UUIDv7,
  decision: 'approved' | 'denied' | 'cancelled',
  resolvedBy: ApprovalResolver,
): Promise<{ success: boolean; error?: string }> {
  const { approvalRequestRepo, approvalDecisionRepo, eventBus, idGen, tsGen } = deps;

  const request = await approvalRequestRepo.get(requestId);
  if (!request) {
    return { success: false, error: `Approval request ${requestId} not found` };
  }

  if (request.status !== 'pending') {
    return { success: false, error: `Approval request ${requestId} is already resolved (status: ${request.status})` };
  }

  // Update the request status
  const updated: ApprovalRequest = {
    ...request,
    status: decision as ApprovalStatus,
  };
  await approvalRequestRepo.put(updated);

  // Persist decision record
  const decisionRecord: ApprovalDecisionRecord = {
    id: idGen(),
    requestId,
    decision,
    resolvedBy,
    resolvedAt: tsGen(),
  };
  await approvalDecisionRepo.put(decisionRecord);

  // Emit event
  eventBus.emit({
    eventId: idGen(),
    runId: request.runId,
    timestamp: tsGen(),
    type: 'approval.resolved',
    payload: {
      decision,
      resolvedBy,
    },
  });

  return { success: true };
}

export async function getPendingApprovals(
  deps: ApprovalWorkflowServiceDeps,
): Promise<ApprovalRequest[]> {
  return deps.approvalRequestRepo.getPending();
}

export async function getApprovalsByRunId(
  deps: ApprovalWorkflowServiceDeps,
  runId: UUIDv7,
): Promise<ApprovalRequest[]> {
  return deps.approvalRequestRepo.getByRunId(runId);
}
