import { createStore } from 'zustand/vanilla';
import type { UUIDv7 } from '@/types';
import type {
  SkillWorkspace,
  SkillWorkspaceArtifact,
  SkillWorkspaceApprovalRef,
} from '@/types/skill-workspace';
import type { SkillWorkspaceOperations, CreateWorkspaceParams } from '@/types/skill-workspace-operations';

export interface SkillWorkspaceStoreDeps {
  workspaceService: SkillWorkspaceOperations;
}

export interface SkillWorkspaceStoreState {
  workspaces: SkillWorkspace[];
  activeSkillId: string | null;
  selectedWorkspaceId: UUIDv7 | null;
  selectedWorkspace: SkillWorkspace | null;
  artifacts: SkillWorkspaceArtifact[];
  approvalRefs: SkillWorkspaceApprovalRef[];
  loading: boolean;
  error: string | null;

  loadWorkspaces(skillId: string): Promise<void>;
  selectWorkspace(id: UUIDv7 | null): Promise<void>;
  createWorkspace(params: CreateWorkspaceParams): Promise<SkillWorkspace>;
  archiveWorkspace(id: UUIDv7): Promise<void>;
  pauseWorkspace(id: UUIDv7): Promise<void>;
  resumeWorkspace(id: UUIDv7): Promise<void>;
  loadArtifacts(workspaceId: UUIDv7): Promise<void>;
  loadApprovalRefs(workspaceId: UUIDv7): Promise<void>;
}

export function createSkillWorkspaceStore(deps: SkillWorkspaceStoreDeps) {
  const { workspaceService } = deps;

  return createStore<SkillWorkspaceStoreState>((set, get) => ({
    workspaces: [],
    activeSkillId: null,
    selectedWorkspaceId: null,
    selectedWorkspace: null,
    artifacts: [],
    approvalRefs: [],
    loading: false,
    error: null,

    async loadWorkspaces(skillId: string) {
      set({ loading: true, error: null, activeSkillId: skillId });
      try {
        const workspaces = await workspaceService.list(skillId as UUIDv7);
        set({ workspaces, loading: false });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    async selectWorkspace(id: UUIDv7 | null) {
      if (id === null) {
        set({ selectedWorkspaceId: null, selectedWorkspace: null, artifacts: [], approvalRefs: [] });
        return;
      }
      const workspace = await workspaceService.get(id);
      const artifacts = await workspaceService.listArtifacts(id);
      const approvalRefs = await workspaceService.listApprovalRefs(id);
      set({
        selectedWorkspaceId: id,
        selectedWorkspace: workspace ?? null,
        artifacts,
        approvalRefs,
      });
    },

    async createWorkspace(params: CreateWorkspaceParams) {
      const workspace = await workspaceService.create(params);
      set({ workspaces: [...get().workspaces, workspace] });
      return workspace;
    },

    async archiveWorkspace(id: UUIDv7) {
      const updated = await workspaceService.archive(id);
      set({ workspaces: get().workspaces.map((w) => (w.id === id ? updated : w)) });
    },

    async pauseWorkspace(id: UUIDv7) {
      const updated = await workspaceService.pause(id);
      set({ workspaces: get().workspaces.map((w) => (w.id === id ? updated : w)) });
    },

    async resumeWorkspace(id: UUIDv7) {
      const updated = await workspaceService.resume(id);
      set({ workspaces: get().workspaces.map((w) => (w.id === id ? updated : w)) });
    },

    async loadArtifacts(workspaceId: UUIDv7) {
      const artifacts = await workspaceService.listArtifacts(workspaceId);
      set({ artifacts });
    },

    async loadApprovalRefs(workspaceId: UUIDv7) {
      const approvalRefs = await workspaceService.listApprovalRefs(workspaceId);
      set({ approvalRefs });
    },
  }));
}
