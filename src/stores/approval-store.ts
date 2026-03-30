import { createStore } from 'zustand/vanilla';
import type { UUIDv7, IsoDateString, ApprovalRequest } from '@/types';
import type {
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
  AgentRunRepository,
  RunCheckpointRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunRuntimeManager } from '@/lib/runtime/run-runtime-manager';
import {
  resolveApproval,
  getPendingApprovals,
} from '@/lib/runtime/approval-workflow-service';
import { resumeRun } from '@/lib/runtime/run-resume-service';

export interface ApprovalStoreDeps {
  approvalRequestRepo: ApprovalRequestRepository;
  approvalDecisionRepo: ApprovalDecisionRepository;
  runRepo: AgentRunRepository;
  checkpointRepo: RunCheckpointRepository;
  runRuntimeManager: RunRuntimeManager;
  eventBus: RuntimeEventBus;
  addCommandToWhitelist?: (command: string, source: 'approval_card' | 'settings') => Promise<void>;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface ApprovalStoreState {
  pendingApprovals: ApprovalRequest[];
  resolvedApprovals: ApprovalRequest[];
  selectedApprovalId: UUIDv7 | null;
  loading: boolean;
  error: string | null;

  loadPendingApprovals(): Promise<void>;
  loadResolvedApprovals(): Promise<void>;
  approveRequest(requestId: UUIDv7): Promise<void>;
  approveAndWhitelistRequest(requestId: UUIDv7, command: string): Promise<void>;
  denyRequest(requestId: UUIDv7): Promise<void>;
  cancelRequest(requestId: UUIDv7): Promise<void>;
  selectApproval(id: UUIDv7 | null): void;
}

export function createApprovalStore(deps: ApprovalStoreDeps) {
  const workflowDeps = {
    approvalRequestRepo: deps.approvalRequestRepo,
    approvalDecisionRepo: deps.approvalDecisionRepo,
    eventBus: deps.eventBus,
    idGen: deps.idGen,
    tsGen: deps.tsGen,
  };

  const resumeDeps = {
    runRepo: deps.runRepo,
    approvalRequestRepo: deps.approvalRequestRepo,
    approvalDecisionRepo: deps.approvalDecisionRepo,
    checkpointRepo: deps.checkpointRepo,
    runRuntimeManager: deps.runRuntimeManager,
    eventBus: deps.eventBus,
    idGen: deps.idGen,
    tsGen: deps.tsGen,
  };

  return createStore<ApprovalStoreState>((set, get) => ({
    pendingApprovals: [],
    resolvedApprovals: [],
    selectedApprovalId: null,
    loading: false,
    error: null,

    async loadPendingApprovals() {
      set({ loading: true, error: null });
      try {
        const pending = await getPendingApprovals(workflowDeps);
        set({ pendingApprovals: pending, loading: false });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    async loadResolvedApprovals() {
      set({ loading: true, error: null });
      try {
        const all = await deps.approvalRequestRepo.getAll();
        const resolved = all.filter(r => r.status !== 'pending');
        set({ resolvedApprovals: resolved, loading: false });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    async approveRequest(requestId: UUIDv7) {
      set({ error: null });
      const result = await resolveApproval(workflowDeps, requestId, 'approved', 'user');
      if (!result.success) {
        return;
      }
      const resumeResult = await resumeRun(resumeDeps, requestId);
      if (!resumeResult.success) {
        set({ error: `Approval approved but resume failed: ${resumeResult.error}` });
      }
      set({ pendingApprovals: get().pendingApprovals.filter(r => r.id !== requestId) });
    },

    async approveAndWhitelistRequest(requestId: UUIDv7, command: string) {
      if (deps.addCommandToWhitelist) {
        await deps.addCommandToWhitelist(command, 'approval_card');
      }
      await get().approveRequest(requestId);
    },

    async denyRequest(requestId: UUIDv7) {
      set({ error: null });
      const result = await resolveApproval(workflowDeps, requestId, 'denied', 'user');
      if (!result.success) {
        return;
      }
      const resumeResult = await resumeRun(resumeDeps, requestId);
      if (!resumeResult.success) {
        set({ error: `Denial processing failed: ${resumeResult.error}` });
      }
      set({ pendingApprovals: get().pendingApprovals.filter(r => r.id !== requestId) });
    },

    async cancelRequest(requestId: UUIDv7) {
      set({ error: null });
      const result = await resolveApproval(workflowDeps, requestId, 'cancelled', 'user');
      if (!result.success) {
        return;
      }
      const resumeResult = await resumeRun(resumeDeps, requestId);
      if (!resumeResult.success) {
        set({ error: `Cancellation processing failed: ${resumeResult.error}` });
      }
      set({ pendingApprovals: get().pendingApprovals.filter(r => r.id !== requestId) });
    },

    selectApproval(id: UUIDv7 | null) {
      set({ selectedApprovalId: id });
    },
  }));
}
