import type { UUIDv7 } from '@/types';
import type {
  SkillWorkspace,
  SkillWorkspaceArtifact,
  SkillWorkspaceApprovalRef,
} from '@/types/skill-workspace';
import type {
  SkillWorkspaceOperations,
  CreateWorkspaceParams,
  UpdateWorkspaceParams,
  CreateArtifactParams,
  UpdateArtifactParams,
  AttachApprovalRefParams,
} from '@/types/skill-workspace-operations';
import type {
  SkillWorkspaceRepository,
  SkillWorkspaceArtifactRepository,
  SkillWorkspaceApprovalRefRepository,
} from '@/lib/db/repositories/interfaces';
import { generateId, now } from '@/lib/agent/id';

export class SkillWorkspaceService implements SkillWorkspaceOperations {
  constructor(
    private readonly workspaces: SkillWorkspaceRepository,
    private readonly artifacts: SkillWorkspaceArtifactRepository,
    private readonly approvalRefs: SkillWorkspaceApprovalRefRepository,
  ) {}

  async create(params: CreateWorkspaceParams): Promise<SkillWorkspace> {
    const timestamp = now();
    const workspace: SkillWorkspace = {
      id: generateId(),
      skillId: params.skillId,
      name: params.name,
      description: params.description ?? null,
      status: 'active',
      metadata: params.metadata ?? {},
      state: params.state ?? {},
      currentPhase: null,
      currentRole: null,
      lockVersion: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await this.workspaces.put(workspace);
    return workspace;
  }

  async list(skillId: UUIDv7): Promise<SkillWorkspace[]> {
    return this.workspaces.getBySkillId(skillId);
  }

  async get(workspaceId: UUIDv7): Promise<SkillWorkspace | undefined> {
    return this.workspaces.get(workspaceId);
  }

  async update(workspaceId: UUIDv7, params: UpdateWorkspaceParams): Promise<SkillWorkspace> {
    const existing = await this.workspaces.get(workspaceId);
    if (!existing) throw new Error(`SkillWorkspace not found: ${workspaceId}`);

    const updated: SkillWorkspace = {
      ...existing,
      name: params.name ?? existing.name,
      description: params.description !== undefined ? params.description : existing.description,
      metadata: params.metadata ?? existing.metadata,
      state: params.state ?? existing.state,
      updatedAt: now(),
    };
    await this.workspaces.put(updated);
    return updated;
  }

  async archive(workspaceId: UUIDv7): Promise<SkillWorkspace> {
    return this.setStatus(workspaceId, 'archived');
  }

  async pause(workspaceId: UUIDv7): Promise<SkillWorkspace> {
    return this.setStatus(workspaceId, 'paused');
  }

  async resume(workspaceId: UUIDv7): Promise<SkillWorkspace> {
    return this.setStatus(workspaceId, 'active');
  }

  async setCurrentPhase(workspaceId: UUIDv7, phase: string | null): Promise<SkillWorkspace> {
    const existing = await this.workspaces.get(workspaceId);
    if (!existing) throw new Error(`SkillWorkspace not found: ${workspaceId}`);

    const updated: SkillWorkspace = { ...existing, currentPhase: phase, updatedAt: now() };
    await this.workspaces.put(updated);
    return updated;
  }

  async setCurrentRole(workspaceId: UUIDv7, role: string | null): Promise<SkillWorkspace> {
    const existing = await this.workspaces.get(workspaceId);
    if (!existing) throw new Error(`SkillWorkspace not found: ${workspaceId}`);

    const updated: SkillWorkspace = { ...existing, currentRole: role, updatedAt: now() };
    await this.workspaces.put(updated);
    return updated;
  }

  async listArtifacts(workspaceId: UUIDv7): Promise<SkillWorkspaceArtifact[]> {
    return this.artifacts.getByWorkspaceId(workspaceId);
  }

  async createArtifact(params: CreateArtifactParams): Promise<SkillWorkspaceArtifact> {
    const workspace = await this.workspaces.get(params.workspaceId);
    if (!workspace) throw new Error(`SkillWorkspace not found: ${params.workspaceId}`);
    if (params.skillId !== workspace.skillId) {
      throw new Error(`Artifact skillId mismatch: expected ${workspace.skillId}, got ${params.skillId}`);
    }

    const timestamp = now();

    // Determine version number: increment parent's version or start at 1
    let version = 1;
    if (params.parentArtifactId) {
      const parent = await this.artifacts.get(params.parentArtifactId);
      if (parent) {
        version = parent.version + 1;
      }
    }

    const artifact: SkillWorkspaceArtifact = {
      id: generateId(),
      workspaceId: params.workspaceId,
      skillId: params.skillId,
      type: params.type,
      title: params.title,
      status: 'draft',
      content: params.content,
      parentArtifactId: params.parentArtifactId ?? null,
      version,
      createdByRunId: params.createdByRunId ?? null,
      createdByRole: params.createdByRole ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await this.artifacts.put(artifact);
    return artifact;
  }

  async updateArtifact(artifactId: UUIDv7, params: UpdateArtifactParams): Promise<SkillWorkspaceArtifact> {
    const existing = await this.artifacts.get(artifactId);
    if (!existing) throw new Error(`SkillWorkspaceArtifact not found: ${artifactId}`);

    const updated: SkillWorkspaceArtifact = {
      ...existing,
      title: params.title ?? existing.title,
      status: params.status ?? existing.status,
      content: params.content ?? existing.content,
      updatedAt: now(),
    };
    await this.artifacts.put(updated);
    return updated;
  }

  async listApprovalRefs(workspaceId: UUIDv7): Promise<SkillWorkspaceApprovalRef[]> {
    return this.approvalRefs.getByWorkspaceId(workspaceId);
  }

  async attachApprovalRef(params: AttachApprovalRefParams): Promise<SkillWorkspaceApprovalRef> {
    const timestamp = now();
    const ref: SkillWorkspaceApprovalRef = {
      id: generateId(),
      workspaceId: params.workspaceId,
      approvalId: params.approvalId,
      kind: params.kind,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await this.approvalRefs.put(ref);
    return ref;
  }

  private async setStatus(workspaceId: UUIDv7, status: SkillWorkspace['status']): Promise<SkillWorkspace> {
    const existing = await this.workspaces.get(workspaceId);
    if (!existing) throw new Error(`SkillWorkspace not found: ${workspaceId}`);

    const updated: SkillWorkspace = { ...existing, status, updatedAt: now() };
    await this.workspaces.put(updated);
    return updated;
  }
}
