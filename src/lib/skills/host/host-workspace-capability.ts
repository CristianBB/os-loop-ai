import type { SkillHostWorkspace } from '@/types/skill-module';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { UUIDv7 } from '@/types/common';

export interface HostWorkspaceDeps {
  service: SkillWorkspaceOperations;
  workspaceId: UUIDv7;
  skillId: UUIDv7;
  runId?: UUIDv7;
}

/**
 * Creates the `host.workspace` capability for skill module execution.
 * Delegates all operations to the runtime-owned SkillWorkspaceOperations service.
 */
export function createHostWorkspace(deps: HostWorkspaceDeps): SkillHostWorkspace {
  const { service, workspaceId, skillId, runId } = deps;

  return {
    async getState(): Promise<Record<string, unknown>> {
      const ws = await service.get(workspaceId);
      return ws?.state ?? {};
    },

    async setState(state: Record<string, unknown>): Promise<void> {
      await service.update(workspaceId, { state });
    },

    async createArtifact(artifact: {
      type: string;
      title: string;
      content: Record<string, unknown>;
      parentArtifactId?: string;
      createdByRole?: string;
    }): Promise<{ id: string }> {
      const created = await service.createArtifact({
        workspaceId,
        skillId,
        type: artifact.type,
        title: artifact.title,
        content: artifact.content,
        parentArtifactId: artifact.parentArtifactId ?? null,
        createdByRole: artifact.createdByRole ?? null,
        createdByRunId: runId ?? null,
      });
      return { id: created.id };
    },

    async updateArtifact(artifactId: string, params: {
      title?: string;
      status?: string;
      content?: Record<string, unknown>;
    }): Promise<void> {
      await service.updateArtifact(artifactId as UUIDv7, params);
    },

    async listArtifacts(): Promise<Array<{
      id: string;
      type: string;
      title: string;
      status: string;
      version: number;
    }>> {
      const artifacts = await service.listArtifacts(workspaceId);
      return artifacts.map(a => ({
        id: a.id,
        type: a.type,
        title: a.title,
        status: a.status,
        version: a.version,
      }));
    },

    async setPhase(phase: string): Promise<void> {
      await service.setCurrentPhase(workspaceId, phase);
    },

    async setRole(role: string): Promise<void> {
      await service.setCurrentRole(workspaceId, role);
    },

    async attachApprovalRef(approvalId: string, kind: string): Promise<void> {
      await service.attachApprovalRef({
        workspaceId,
        approvalId: approvalId as UUIDv7,
        kind,
      });
    },
  };
}
