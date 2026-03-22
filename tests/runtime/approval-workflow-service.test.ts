import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, RuntimeEvent, AgentDecision, RuntimeEventType, RuntimeEventOf } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  StubApprovalRequestRepository,
  StubApprovalDecisionRepository,
  makeApprovalRequest,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import {
  createApprovalRequest,
  resolveApproval,
  getPendingApprovals,
  getApprovalsByRunId,
} from '@/lib/runtime/approval-workflow-service';
import type { ApprovalWorkflowServiceDeps } from '@/lib/runtime/approval-workflow-service';

function createStubEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
  const emitted: RuntimeEvent[] = [];
  return {
    emitted,
    subscribe: () => () => {},
    subscribeAll: () => () => {},
    emit: <T extends RuntimeEventType>(event: RuntimeEventOf<T>) => { emitted.push(event as RuntimeEvent); },
  };
}

describe('ApprovalWorkflowService', () => {
  let approvalRequestRepo: StubApprovalRequestRepository;
  let approvalDecisionRepo: StubApprovalDecisionRepository;
  let eventBus: ReturnType<typeof createStubEventBus>;
  let deps: ApprovalWorkflowServiceDeps;

  const runId = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
  const sessionId = '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7;

  beforeEach(() => {
    approvalRequestRepo = new StubApprovalRequestRepository();
    approvalDecisionRepo = new StubApprovalDecisionRepository();
    eventBus = createStubEventBus();
    deps = {
      approvalRequestRepo,
      approvalDecisionRepo,
      eventBus,
      idGen: makeSequentialIdGen(),
      tsGen: makeTimestampGen(),
    };
  });

  describe('createApprovalRequest', () => {
    it('persists an ApprovalRequest with pending status and gated decision', async () => {
      const gatedDecision: AgentDecision = {
        type: 'self_modify_document',
        documentType: 'user_model',
        patch: { preferences: { theme: 'dark' } },
      };

      const request = await createApprovalRequest(
        deps, runId, sessionId, 'self_modify_document', 'Requires approval', ['approve', 'deny'], gatedDecision,
      );

      expect(request.status).toBe('pending');
      expect(request.runId).toBe(runId);
      expect(request.sessionId).toBe(sessionId);
      expect(request.gatedDecision).toEqual(gatedDecision as unknown as Record<string, unknown>);

      const persisted = await approvalRequestRepo.get(request.id);
      expect(persisted).toBeDefined();
      expect(persisted!.status).toBe('pending');
    });

    it('emits approval.created event', async () => {
      await createApprovalRequest(
        deps, runId, sessionId, 'self_modify_document', 'Requires approval', ['approve', 'deny'], null,
      );

      const createdEvents = eventBus.emitted.filter(e => e.type === 'approval.created');
      expect(createdEvents).toHaveLength(1);
      expect(createdEvents[0].payload).toMatchObject({
        runId,
        action: 'self_modify_document',
        reason: 'Requires approval',
      });
    });
  });

  describe('resolveApproval', () => {
    it('approved updates status and persists decision record', async () => {
      const request = makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7 });
      await approvalRequestRepo.put(request);

      const result = await resolveApproval(deps, request.id, 'approved', 'user');
      expect(result.success).toBe(true);

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('approved');

      const decisions = await approvalDecisionRepo.getByRequestId(request.id);
      expect(decisions).toHaveLength(1);
      expect(decisions[0].decision).toBe('approved');
      expect(decisions[0].resolvedBy).toBe('user');
    });

    it('denied updates status correctly', async () => {
      const request = makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000051' as UUIDv7 });
      await approvalRequestRepo.put(request);

      const result = await resolveApproval(deps, request.id, 'denied', 'user');
      expect(result.success).toBe(true);

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('denied');
    });

    it('cancelled updates status correctly', async () => {
      const request = makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000052' as UUIDv7 });
      await approvalRequestRepo.put(request);

      const result = await resolveApproval(deps, request.id, 'cancelled', 'user');
      expect(result.success).toBe(true);

      const updated = await approvalRequestRepo.get(request.id);
      expect(updated!.status).toBe('cancelled');
    });

    it('emits approval.resolved event', async () => {
      const request = makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000053' as UUIDv7 });
      await approvalRequestRepo.put(request);

      await resolveApproval(deps, request.id, 'approved', 'user');

      const resolved = eventBus.emitted.filter(e => e.type === 'approval.resolved');
      expect(resolved).toHaveLength(1);
      expect(resolved[0].payload).toMatchObject({ decision: 'approved', resolvedBy: 'user' });
    });

    it('returns error when resolving already-resolved request', async () => {
      const request = makeApprovalRequest({
        id: '01942e8f-8e3a-7000-8000-000000000054' as UUIDv7,
        status: 'approved',
      });
      await approvalRequestRepo.put(request);

      const result = await resolveApproval(deps, request.id, 'denied', 'user');
      expect(result.success).toBe(false);
      expect(result.error).toContain('already resolved');
    });

    it('returns error when resolving non-existent request', async () => {
      const result = await resolveApproval(
        deps, '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7, 'approved', 'user',
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('getPendingApprovals', () => {
    it('returns only pending requests', async () => {
      await approvalRequestRepo.put(makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000060' as UUIDv7, status: 'pending' }));
      await approvalRequestRepo.put(makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000061' as UUIDv7, status: 'approved' }));

      const pending = await getPendingApprovals(deps);
      expect(pending).toHaveLength(1);
      expect(pending[0].status).toBe('pending');
    });
  });

  describe('getApprovalsByRunId', () => {
    it('returns all requests for a run', async () => {
      await approvalRequestRepo.put(makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000070' as UUIDv7, runId }));
      await approvalRequestRepo.put(makeApprovalRequest({ id: '01942e8f-8e3a-7000-8000-000000000071' as UUIDv7, runId: '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7 }));

      const results = await getApprovalsByRunId(deps, runId);
      expect(results).toHaveLength(1);
      expect(results[0].runId).toBe(runId);
    });
  });
});
