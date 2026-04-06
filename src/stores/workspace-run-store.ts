import { createStore } from 'zustand/vanilla';
import type { UUIDv7 } from '@/types';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';
import type {
  WorkspaceRun,
  UserInputRequest,
  BridgeJobRef,
  WorkspaceRunEvent,
} from '@/types/workspace-run';
import type {
  SkillWorkspaceRepository,
  SkillWorkspaceArtifactRepository,
  SkillWorkspaceApprovalRefRepository,
  WorkspaceRunRepository,
  UserInputRequestRepository,
  BridgeJobRefRepository,
  WorkspaceRunEventRepository,
  WorkspaceRunCheckpointRepository,
} from '@/lib/db/repositories/interfaces';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';

export interface WorkspaceRunStoreDeps {
  workspaceRepo: SkillWorkspaceRepository;
  runRepo: WorkspaceRunRepository;
  inputRepo: UserInputRequestRepository;
  bridgeJobRepo: BridgeJobRefRepository;
  artifactRepo: SkillWorkspaceArtifactRepository;
  approvalRefRepo: SkillWorkspaceApprovalRefRepository;
  eventRepo: WorkspaceRunEventRepository;
  checkpointRepo: WorkspaceRunCheckpointRepository;
  lifecycle: WorkspaceRunLifecycleService;
}

export interface WorkspaceRunStoreState {
  workspace: SkillWorkspace | null;
  runs: WorkspaceRun[];
  activeRun: WorkspaceRun | null;
  inputRequests: UserInputRequest[];
  bridgeJobs: BridgeJobRef[];
  artifacts: SkillWorkspaceArtifact[];
  events: WorkspaceRunEvent[];
  loading: boolean;
  error: string | null;

  loadWorkspaceDetail(workspaceId: UUIDv7): Promise<void>;
  answerUserInput(requestId: UUIDv7, response: Record<string, unknown>): Promise<void>;
  cancelUserInput(requestId: UUIDv7): Promise<void>;
  pauseRun(runId: UUIDv7): Promise<void>;
  cancelRun(runId: UUIDv7): Promise<void>;
  completeRun(runId: UUIDv7): Promise<void>;
  continueRun(runId: UUIDv7): Promise<void>;
  retryRun(runId: UUIDv7): Promise<void>;
}

export function createWorkspaceRunStore(deps: WorkspaceRunStoreDeps) {
  const { workspaceRepo, runRepo, inputRepo, bridgeJobRepo, artifactRepo, eventRepo, lifecycle } = deps;

  return createStore<WorkspaceRunStoreState>((set, get) => ({
    workspace: null,
    runs: [],
    activeRun: null,
    inputRequests: [],
    bridgeJobs: [],
    artifacts: [],
    events: [],
    loading: false,
    error: null,

    async loadWorkspaceDetail(workspaceId: UUIDv7) {
      set({ loading: true, error: null });
      try {
        const workspace = await workspaceRepo.get(workspaceId);
        if (!workspace) {
          console.warn(`[WorkspaceRunStore] loadWorkspaceDetail: workspace "${workspaceId}" not found in DB`);
          const all = await workspaceRepo.getAll();
          console.warn(`[WorkspaceRunStore] Total workspaces in DB: ${all.length}`, all.map(w => ({ id: w.id, skillId: w.skillId, name: w.name })));
        }
        const runs = await runRepo.listByWorkspace(workspaceId);
        const activeRun = await runRepo.getActiveByWorkspace(workspaceId);
        const inputRequests = await inputRepo.listByWorkspace(workspaceId);
        const bridgeJobs = await bridgeJobRepo.listByWorkspace(workspaceId);
        const artifacts = await artifactRepo.getByWorkspaceId(workspaceId);
        const events = await eventRepo.listRecentByWorkspace(workspaceId, 50);

        set({
          workspace: workspace ?? null,
          runs,
          activeRun: activeRun ?? null,
          inputRequests,
          bridgeJobs,
          artifacts,
          events,
          loading: false,
        });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    async answerUserInput(requestId: UUIDv7, response: Record<string, unknown>) {
      try {
        await lifecycle.answerUserInput(requestId, response);
        const { workspace } = get();
        if (workspace) await get().loadWorkspaceDetail(workspace.id);
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    async cancelUserInput(requestId: UUIDv7) {
      try {
        await lifecycle.cancelUserInput(requestId);
        const { workspace } = get();
        if (workspace) await get().loadWorkspaceDetail(workspace.id);
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    async pauseRun(runId: UUIDv7) {
      await lifecycle.transitionTo(runId, 'paused', 'User paused run');
      const { workspace } = get();
      if (workspace) await get().loadWorkspaceDetail(workspace.id);
    },

    async cancelRun(runId: UUIDv7) {
      await lifecycle.markCancelled(runId);
      const { workspace } = get();
      if (workspace) await get().loadWorkspaceDetail(workspace.id);
    },

    async completeRun(runId: UUIDv7) {
      await lifecycle.markCompleted(runId);
      const { workspace } = get();
      if (workspace) await get().loadWorkspaceDetail(workspace.id);
    },

    async continueRun(runId: UUIDv7) {
      await lifecycle.transitionTo(runId, 'running', 'User continued run');
      const { workspace } = get();
      if (workspace) await get().loadWorkspaceDetail(workspace.id);
    },

    async retryRun(runId: UUIDv7) {
      const oldRun = await runRepo.get(runId);
      if (!oldRun) throw new Error(`Run not found: ${runId}`);

      const isTerminal = oldRun.status === 'failed' || oldRun.status === 'cancelled' || oldRun.status === 'completed';

      // Use checkpoint-based retry when a checkpoint exists and run isn't already terminal
      const latestCheckpoint = await deps.checkpointRepo.getLatestByRun(runId);
      if (latestCheckpoint && !isTerminal) {
        await lifecycle.retryFromCheckpoint(runId);
      } else {
        // Cancel the target run if still active
        if (!isTerminal) {
          await lifecycle.markCancelled(runId);
        }
        // Cancel any lingering active run in the workspace
        // (e.g. orphaned queued runs from previous failed retry attempts)
        const lingering = await lifecycle.getActiveRun(oldRun.workspaceId);
        if (lingering) {
          await lifecycle.markCancelled(lingering.id);
        }
        // Discard any unresolved dirty state that blocks new runs
        const dirty = await runRepo.getUnresolvedDirtyByWorkspace(oldRun.workspaceId);
        if (dirty) {
          await lifecycle.discardDirtyState(dirty.id);
        }
        await lifecycle.startRun(oldRun.workspaceId, oldRun.skillId, oldRun.currentPhase ?? undefined);
      }

      const { workspace } = get();
      if (workspace) await get().loadWorkspaceDetail(workspace.id);
    },
  }));
}
