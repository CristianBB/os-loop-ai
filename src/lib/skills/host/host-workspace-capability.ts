import type { SkillHostWorkspace } from '@/types/skill-module';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { UUIDv7 } from '@/types/common';

export interface HostWorkspaceDeps {
  service: SkillWorkspaceOperations;
  workspaceId: UUIDv7;
  skillId: UUIDv7;
}

/**
 * Creates the `host.workspace` capability for skill module execution.
 * Delegates all operations to the runtime-owned SkillWorkspaceOperations service.
 */
export function createHostWorkspace(deps: HostWorkspaceDeps): SkillHostWorkspace {
  const { service, workspaceId, skillId } = deps;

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
    }): Promise<{ id: string }> {
      const created = await service.createArtifact({
        workspaceId,
        skillId,
        ...artifact,
      });
      return { id: created.id };
    },

    async setPhase(phase: string): Promise<void> {
      await service.setCurrentPhase(workspaceId, phase);
    },
  };
}
