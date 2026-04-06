import type { IsoDateString, UUIDv7, Timestamped } from '@/types';
import type {
  WorkspaceRun,
  WorkspaceRunStatus,
  UserInputRequest,
  BridgeJobRef,
  BridgeJobStatus,
  WorkspaceRunCheckpoint,
} from '@/types/workspace-run';

type Mutable<T> = { -readonly [P in keyof T]: T[P] };
type MutableTimestamped<T extends Timestamped> = Mutable<T>;
import type {
  WorkspaceRunRepository,
  WorkspaceRunCheckpointRepository,
  WorkspaceRunEventRepository,
  UserInputRequestRepository,
  BridgeJobRefRepository,
  SkillWorkspaceRepository,
} from '@/lib/db/repositories/interfaces';
import { isValidTransition } from './workspace-run-state-machine';

export interface WorkspaceRunLifecycleDeps {
  readonly runRepo: WorkspaceRunRepository;
  readonly checkpointRepo: WorkspaceRunCheckpointRepository;
  readonly eventRepo: WorkspaceRunEventRepository;
  readonly inputRepo: UserInputRequestRepository;
  readonly bridgeJobRepo: BridgeJobRefRepository;
  readonly workspaceRepo?: SkillWorkspaceRepository;
  readonly generateId: () => UUIDv7;
  readonly now: () => IsoDateString;
}

export interface WorkspaceRunLifecycleService {
  startRun(workspaceId: UUIDv7, skillId: UUIDv7, initialPhase?: string): Promise<WorkspaceRun>;
  transitionTo(runId: UUIDv7, newStatus: WorkspaceRunStatus, reason?: string): Promise<WorkspaceRun>;
  updateProgress(runId: UUIDv7, opts: {
    phase?: string;
    role?: string;
    step?: string;
    percent?: number;
    message?: string;
  }): Promise<void>;
  createCheckpoint(runId: UUIDv7): Promise<WorkspaceRunCheckpoint>;
  requestUserInput(runId: UUIDv7, opts: {
    title: string;
    message: string;
    inputSchema: Record<string, unknown>;
  }): Promise<UserInputRequest>;
  answerUserInput(requestId: UUIDv7, response: Record<string, unknown>): Promise<void>;
  cancelUserInput(requestId: UUIDv7): Promise<void>;
  /** Cancel all pending user input requests for a run (e.g. on failure/timeout). */
  cancelPendingInputsForRun(runId: UUIDv7): Promise<void>;
  expireUserInput(requestId: UUIDv7): Promise<void>;
  trackBridgeJob(runId: UUIDv7, opts: {
    bridgeRunId: string;
    kind: 'command' | 'install' | 'tool_run';
    requestId: string;
    command: string;
    toolId?: string;
  }): Promise<BridgeJobRef>;
  updateBridgeJobStatus(bridgeJobRefId: UUIDv7, newStatus: BridgeJobStatus): Promise<void>;
  markRecoverable(runId: UUIDv7, opts: { dirty: boolean; checkpointId?: UUIDv7 }): Promise<void>;
  markFailed(runId: UUIDv7, error?: string): Promise<void>;
  markCompleted(runId: UUIDv7): Promise<void>;
  markCancelled(runId: UUIDv7): Promise<void>;
  /** Clear dirty + reviewRequired flags after user has reviewed partial state. */
  acknowledgeReviewRequired(runId: UUIDv7): Promise<void>;
  /** Create a new run from the latest checkpoint, clearing reviewRequired on the old run. */
  retryFromCheckpoint(runId: UUIDv7): Promise<WorkspaceRun>;
  /** Discard dirty state without review; clears dirty + reviewRequired. */
  discardDirtyState(runId: UUIDv7): Promise<void>;
  /** Return the active (non-terminal) run for a workspace, if any. */
  getActiveRun(workspaceId: UUIDv7): Promise<WorkspaceRun | undefined>;
}

const BRIDGE_JOB_TERMINAL: ReadonlySet<BridgeJobStatus> = new Set([
  'completed', 'failed', 'terminated', 'unknown',
]);

export function createWorkspaceRunLifecycleService(
  deps: WorkspaceRunLifecycleDeps,
): WorkspaceRunLifecycleService {
  const { runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo, workspaceRepo, generateId, now } = deps;

  async function getRun(runId: UUIDv7): Promise<WorkspaceRun> {
    const run = await runRepo.get(runId);
    if (!run) throw new Error(`WorkspaceRun not found: ${runId}`);
    return run;
  }

  async function logEvent(runId: UUIDv7, run: WorkspaceRun, event: string, data: Record<string, unknown>): Promise<void> {
    await eventRepo.put({
      id: generateId(),
      workspaceId: run.workspaceId,
      runId,
      skillId: run.skillId,
      event,
      timestamp: now(),
      data,
    });
  }

  function mut<T extends Timestamped>(entity: T): Mutable<T> {
    return entity as Mutable<T>;
  }

  async function doTransition(run: WorkspaceRun, newStatus: WorkspaceRunStatus, reason?: string): Promise<WorkspaceRun> {
    if (!isValidTransition(run.status, newStatus)) {
      throw new Error(`Invalid transition: ${run.status} -> ${newStatus}`);
    }
    const oldStatus = run.status;
    const m = mut(run);
    m.status = newStatus;
    m.updatedAt = now();
    await runRepo.put(m);
    await logEvent(run.id, run, 'run.status_changed', { from: oldStatus, to: newStatus, reason: reason ?? null });
    return m;
  }

  async function clearWaitingFor(run: WorkspaceRun): Promise<void> {
    const m = mut(run);
    m.waitingFor = { kind: 'none', refId: null, prompt: null };
    m.updatedAt = now();
    await runRepo.put(m);
  }

  /** Cancel all pending inputs for a run without touching run.waitingFor (used before terminal transitions). */
  async function cancelPendingInputsForRunInternal(runId: UUIDv7): Promise<void> {
    const pending = await inputRepo.listPendingByRun(runId);
    for (const req of pending) {
      const mReq = mut(req);
      mReq.status = 'cancelled';
      mReq.updatedAt = now();
      await inputRepo.put(mReq);
    }
  }

  return {
    async startRun(workspaceId, skillId, initialPhase) {
      const existing = await runRepo.getActiveByWorkspace(workspaceId);
      if (existing) {
        throw new Error(`Workspace ${workspaceId} already has an active run: ${existing.id}`);
      }

      const unresolvedDirty = await runRepo.getUnresolvedDirtyByWorkspace(workspaceId);
      if (unresolvedDirty) {
        throw new Error(
          `Workspace ${workspaceId} has unresolved dirty state from run ${unresolvedDirty.id}. Acknowledge or discard before starting a new run.`,
        );
      }

      const id = generateId();
      const timestamp = now();
      const run: WorkspaceRun = {
        id,
        workspaceId,
        skillId,
        status: 'queued',
        startedAt: timestamp,
        completedAt: null,
        currentPhase: initialPhase ?? null,
        currentRole: null,
        currentStep: null,
        progress: { percent: null, message: null },
        waitingFor: { kind: 'none', refId: null, prompt: null },
        recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      await runRepo.put(run);
      await logEvent(id, run, 'run.started', { workspaceId, skillId, initialPhase: initialPhase ?? null });
      return run;
    },

    async transitionTo(runId, newStatus, reason) {
      const run = await getRun(runId);
      return doTransition(run, newStatus, reason);
    },

    async updateProgress(runId, opts) {
      const run = await getRun(runId);
      const previousRole = run.currentRole;
      const m = mut(run);
      if (opts.phase !== undefined) m.currentPhase = opts.phase;
      if (opts.role !== undefined) m.currentRole = opts.role;
      if (opts.step !== undefined) m.currentStep = opts.step;
      if (opts.percent !== undefined) m.progress.percent = opts.percent;
      if (opts.message !== undefined) m.progress.message = opts.message;
      m.updatedAt = now();
      await runRepo.put(m);
      await logEvent(runId, m, 'run.progress', { ...opts });

      // Emit dedicated role-change event when the role actually changes
      if (opts.role !== undefined && opts.role !== previousRole) {
        await logEvent(runId, m, 'run.role_changed', { from: previousRole, to: opts.role });
      }
    },

    async createCheckpoint(runId) {
      const run = await getRun(runId);

      // Capture actual workspace state if workspaceRepo is available
      let workspaceStateSnapshot: Record<string, unknown> = {};
      if (workspaceRepo) {
        const workspace = await workspaceRepo.get(run.workspaceId);
        if (workspace) {
          workspaceStateSnapshot = {
            state: workspace.state,
            currentPhase: workspace.currentPhase,
            currentRole: workspace.currentRole,
          };
        }
      }

      const checkpoint: WorkspaceRunCheckpoint = {
        id: generateId(),
        workspaceId: run.workspaceId,
        runId,
        skillId: run.skillId,
        createdAt: now(),
        currentPhase: run.currentPhase,
        currentRole: run.currentRole,
        currentStep: run.currentStep,
        workspaceStateSnapshot,
        runStateSnapshot: {
          status: run.status,
          progress: run.progress,
          waitingFor: run.waitingFor,
        },
      };
      await checkpointRepo.put(checkpoint);
      await logEvent(runId, run, 'run.checkpoint_created', { checkpointId: checkpoint.id });
      return checkpoint;
    },

    async requestUserInput(runId, opts) {
      const run = await getRun(runId);
      const reqId = generateId();
      const request: UserInputRequest = {
        id: reqId,
        workspaceId: run.workspaceId,
        runId,
        skillId: run.skillId,
        title: opts.title,
        message: opts.message,
        inputSchema: opts.inputSchema,
        status: 'pending',
        answeredAt: null,
        response: null,
        createdAt: now(),
        updatedAt: now(),
      };
      await inputRepo.put(request);

      const m = mut(run);
      m.waitingFor = { kind: 'user_input', refId: reqId, prompt: opts.message };
      await doTransition(m, 'waiting_user_input');
      return request;
    },

    async answerUserInput(requestId, response) {
      const request = await inputRepo.get(requestId);
      if (!request) throw new Error(`UserInputRequest not found: ${requestId}`);

      const mReq = mut(request);
      mReq.status = 'answered';
      mReq.answeredAt = now();
      mReq.response = response;
      mReq.updatedAt = now();
      await inputRepo.put(mReq);

      const run = await getRun(request.runId);
      await clearWaitingFor(run);
      await doTransition(run, 'running', 'user input answered');
    },

    async cancelUserInput(requestId) {
      const request = await inputRepo.get(requestId);
      if (!request) throw new Error(`UserInputRequest not found: ${requestId}`);

      const mReq = mut(request);
      mReq.status = 'cancelled';
      mReq.updatedAt = now();
      await inputRepo.put(mReq);

      const run = await getRun(request.runId);
      await clearWaitingFor(run);
    },

    async cancelPendingInputsForRun(runId) {
      const pending = await inputRepo.listPendingByRun(runId);
      for (const req of pending) {
        const mReq = mut(req);
        mReq.status = 'cancelled';
        mReq.updatedAt = now();
        await inputRepo.put(mReq);
      }
      if (pending.length > 0) {
        const run = await getRun(runId);
        await clearWaitingFor(run);
      }
    },

    async expireUserInput(requestId) {
      const request = await inputRepo.get(requestId);
      if (!request) throw new Error(`UserInputRequest not found: ${requestId}`);

      const mReq = mut(request);
      mReq.status = 'expired';
      mReq.updatedAt = now();
      await inputRepo.put(mReq);

      const run = await getRun(request.runId);
      await clearWaitingFor(run);
    },

    async trackBridgeJob(runId, opts) {
      const run = await getRun(runId);
      const refId = generateId();
      const ref: BridgeJobRef = {
        id: refId,
        workspaceId: run.workspaceId,
        runId,
        skillId: run.skillId,
        bridgeRunId: opts.bridgeRunId,
        kind: opts.kind,
        status: 'queued',
        requestId: opts.requestId,
        summary: { command: opts.command, toolId: opts.toolId ?? null },
        createdAt: now(),
        updatedAt: now(),
      };
      await bridgeJobRepo.put(ref);

      const m = mut(run);
      if (m.status !== 'waiting_bridge_job') {
        m.waitingFor = { kind: 'bridge_job', refId, prompt: null };
        await doTransition(m, 'waiting_bridge_job');
      } else {
        m.updatedAt = now();
        await runRepo.put(m);
      }
      return ref;
    },

    async updateBridgeJobStatus(bridgeJobRefId, newStatus) {
      const ref = await bridgeJobRepo.get(bridgeJobRefId);
      if (!ref) throw new Error(`BridgeJobRef not found: ${bridgeJobRefId}`);

      const mRef = mut(ref);
      mRef.status = newStatus;
      mRef.updatedAt = now();
      await bridgeJobRepo.put(mRef);

      if (ref.runId && BRIDGE_JOB_TERMINAL.has(newStatus)) {
        const activeRefs = await bridgeJobRepo.listActiveByRun(ref.runId);
        if (activeRefs.length === 0) {
          const run = await getRun(ref.runId);
          if (run.status === 'waiting_bridge_job') {
            const mRun = mut(run);
            mRun.waitingFor = { kind: 'none', refId: null, prompt: null };
            await doTransition(mRun, 'running', 'all bridge jobs completed');
          }
        }
      }
    },

    async markRecoverable(runId, opts) {
      const run = await getRun(runId);
      const m = mut(run);
      m.recovery = {
        checkpointId: opts.checkpointId ?? run.recovery.checkpointId,
        recoverable: true,
        dirty: opts.dirty,
        reviewRequired: run.recovery.reviewRequired,
        lastRecoveryError: run.recovery.lastRecoveryError,
      };
      m.updatedAt = now();
      await runRepo.put(m);
      if (m.status !== 'recovering') {
        await doTransition(m, 'recovering', 'marked recoverable');
      }
    },

    async markFailed(runId, error) {
      const run = await getRun(runId);
      const m = mut(run);
      if (error) {
        m.recovery = { ...m.recovery, lastRecoveryError: error };
      }
      if (m.recovery.dirty) {
        m.recovery = { ...m.recovery, reviewRequired: true };
      }
      m.completedAt = now();
      m.updatedAt = now();
      await runRepo.put(m);
      await doTransition(m, 'failed', error);
    },

    async markCompleted(runId) {
      // Cancel any leftover pending inputs before transitioning to terminal state
      await cancelPendingInputsForRunInternal(runId);
      const run = await getRun(runId);
      const m = mut(run);
      m.completedAt = now();
      m.updatedAt = now();
      await runRepo.put(m);
      await doTransition(m, 'completed');
    },

    async markCancelled(runId) {
      // Cancel any leftover pending inputs before transitioning to terminal state
      await cancelPendingInputsForRunInternal(runId);
      const run = await getRun(runId);
      const m = mut(run);
      if (m.recovery.dirty) {
        m.recovery = { ...m.recovery, reviewRequired: true };
      }
      m.completedAt = now();
      m.updatedAt = now();
      await runRepo.put(m);
      await doTransition(m, 'cancelled');
    },

    async acknowledgeReviewRequired(runId) {
      const run = await getRun(runId);
      const m = mut(run);
      m.recovery = { ...m.recovery, dirty: false, reviewRequired: false };
      m.updatedAt = now();
      await runRepo.put(m);
      await logEvent(runId, m, 'run.review_acknowledged', {});
    },

    async retryFromCheckpoint(runId) {
      const run = await getRun(runId);
      const checkpoint = await checkpointRepo.getLatestByRun(runId);
      if (!checkpoint) {
        throw new Error(`No checkpoint available for run ${runId}`);
      }

      // Clear reviewRequired on old run
      const mOld = mut(run);
      mOld.recovery = { ...mOld.recovery, dirty: false, reviewRequired: false };
      mOld.updatedAt = now();
      await runRepo.put(mOld);
      await logEvent(runId, mOld, 'run.retry_from_checkpoint', { checkpointId: checkpoint.id });

      // Create a new run starting from checkpoint state
      const newId = generateId();
      const timestamp = now();
      const newRun: WorkspaceRun = {
        id: newId,
        workspaceId: run.workspaceId,
        skillId: run.skillId,
        status: 'queued',
        startedAt: timestamp,
        completedAt: null,
        currentPhase: checkpoint.currentPhase,
        currentRole: checkpoint.currentRole,
        currentStep: checkpoint.currentStep,
        progress: { percent: null, message: null },
        waitingFor: { kind: 'none', refId: null, prompt: null },
        recovery: { checkpointId: checkpoint.id, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      await runRepo.put(newRun);

      // Restore workspace state from checkpoint snapshot
      if (workspaceRepo && checkpoint.workspaceStateSnapshot && Object.keys(checkpoint.workspaceStateSnapshot).length > 0) {
        const workspace = await workspaceRepo.get(run.workspaceId);
        if (workspace) {
          const snap = checkpoint.workspaceStateSnapshot as {
            state?: Record<string, unknown>;
            currentPhase?: string | null;
            currentRole?: string | null;
          };
          const mWs = workspace as import('@/types/skill-workspace').SkillWorkspace;
          if (snap.state !== undefined) mWs.state = snap.state;
          if (snap.currentPhase !== undefined) mWs.currentPhase = snap.currentPhase;
          if (snap.currentRole !== undefined) mWs.currentRole = snap.currentRole;
          mWs.updatedAt = now();
          await workspaceRepo.put(mWs);
        }
      }

      await logEvent(newId, newRun, 'run.started_from_checkpoint', {
        previousRunId: runId,
        checkpointId: checkpoint.id,
      });
      return newRun;
    },

    async discardDirtyState(runId) {
      const run = await getRun(runId);
      const m = mut(run);
      m.recovery = { ...m.recovery, dirty: false, reviewRequired: false };
      m.updatedAt = now();
      await runRepo.put(m);
      await logEvent(runId, m, 'run.dirty_state_discarded', {});
    },

    async getActiveRun(workspaceId) {
      return runRepo.getActiveByWorkspace(workspaceId);
    },
  };
}
