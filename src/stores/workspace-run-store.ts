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
      try {
        await lifecycle.transitionTo(runId, 'paused', 'User paused run');
        const { workspace } = get();
        if (workspace) await get().loadWorkspaceDetail(workspace.id);
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    async cancelRun(runId: UUIDv7) {
      try {
        await lifecycle.markCancelled(runId);
        const { workspace } = get();
        if (workspace) await get().loadWorkspaceDetail(workspace.id);
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    async continueRun(runId: UUIDv7) {
      try {
        await lifecycle.transitionTo(runId, 'running', 'User continued run');
        const { workspace } = get();
        if (workspace) await get().loadWorkspaceDetail(workspace.id);
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    async retryRun(runId: UUIDv7) {
      try {
        const failedRun = await runRepo.get(runId);
        if (!failedRun) throw new Error(`Run not found: ${runId}`);

        // Use checkpoint-based retry when a checkpoint exists
        const latestCheckpoint = await deps.checkpointRepo.getLatestByRun(runId);
        if (latestCheckpoint) {
          await lifecycle.retryFromCheckpoint(runId);
        } else {
          // No checkpoint — cancel old run and start fresh
          await lifecycle.markCancelled(runId);
          await lifecycle.startRun(failedRun.workspaceId, failedRun.skillId, failedRun.currentPhase ?? undefined);
        }

        const { workspace } = get();
        if (workspace) await get().loadWorkspaceDetail(workspace.id);
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },
  }));
}
