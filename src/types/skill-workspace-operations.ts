import type { UUIDv7 } from './common';
import type {
  SkillWorkspace,
  SkillWorkspaceArtifact,
  SkillWorkspaceArtifactStatus,
  SkillWorkspaceApprovalRef,
} from './skill-workspace';

export interface CreateWorkspaceParams {
  skillId: UUIDv7;
  name: string;
  description?: string | null;
  metadata?: Record<string, unknown>;
  state?: Record<string, unknown>;
}

export interface UpdateWorkspaceParams {
  name?: string;
  description?: string | null;
  metadata?: Record<string, unknown>;
  state?: Record<string, unknown>;
}

export interface CreateArtifactParams {
  workspaceId: UUIDv7;
  skillId: UUIDv7;
  type: string;
  title: string;
  content: Record<string, unknown>;
  parentArtifactId?: UUIDv7 | null;
  createdByRunId?: UUIDv7 | null;
  createdByRole?: string | null;
}

export interface UpdateArtifactParams {
  title?: string;
  status?: SkillWorkspaceArtifactStatus;
  content?: Record<string, unknown>;
}

export interface AttachApprovalRefParams {
  workspaceId: UUIDv7;
  approvalId: UUIDv7;
  kind: string;
}

/** Runtime operations contract for skill workspace management. */
export interface SkillWorkspaceOperations {
  create(params: CreateWorkspaceParams): Promise<SkillWorkspace>;
  list(skillId: UUIDv7): Promise<SkillWorkspace[]>;
  get(workspaceId: UUIDv7): Promise<SkillWorkspace | undefined>;
  update(workspaceId: UUIDv7, params: UpdateWorkspaceParams): Promise<SkillWorkspace>;
  archive(workspaceId: UUIDv7): Promise<SkillWorkspace>;
  pause(workspaceId: UUIDv7): Promise<SkillWorkspace>;
  resume(workspaceId: UUIDv7): Promise<SkillWorkspace>;
  setCurrentPhase(workspaceId: UUIDv7, phase: string | null): Promise<SkillWorkspace>;
  setCurrentRole(workspaceId: UUIDv7, role: string | null): Promise<SkillWorkspace>;

  listArtifacts(workspaceId: UUIDv7): Promise<SkillWorkspaceArtifact[]>;
  createArtifact(params: CreateArtifactParams): Promise<SkillWorkspaceArtifact>;
  updateArtifact(artifactId: UUIDv7, params: UpdateArtifactParams): Promise<SkillWorkspaceArtifact>;

  listApprovalRefs(workspaceId: UUIDv7): Promise<SkillWorkspaceApprovalRef[]>;
  attachApprovalRef(params: AttachApprovalRefParams): Promise<SkillWorkspaceApprovalRef>;
}
