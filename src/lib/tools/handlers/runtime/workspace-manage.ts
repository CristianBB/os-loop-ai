import type {
  ToolManifest,
  UUIDv7,
  SkillWorkspaceArtifactStatus,
} from '@/types';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface WorkspaceManageDeps {
  workspaceService: SkillWorkspaceOperations;
}

export const WORKSPACE_MANAGE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000400' as UUIDv7,
  name: 'workspace_manage',
  description:
    'Manage skill workspaces. Actions: create, list, get, update, archive, pause, resume, set_phase, set_role, list_artifacts, create_artifact, update_artifact, list_approval_refs, attach_approval_ref.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: [
          'create', 'list', 'get', 'update', 'archive', 'pause', 'resume',
          'set_phase', 'set_role',
          'list_artifacts', 'create_artifact', 'update_artifact',
          'list_approval_refs', 'attach_approval_ref',
        ],
        description: 'The action to perform',
      },
      workspaceId: {
        type: 'string',
        description: 'Workspace ID (required for get, update, archive, pause, resume, set_phase, set_role, list_artifacts, list_approval_refs)',
      },
      skillId: {
        type: 'string',
        description: 'Skill ID (required for create, list, create_artifact)',
      },
      name: {
        type: 'string',
        description: 'Workspace or artifact name/title',
      },
      description: {
        type: ['string', 'null'],
        description: 'Description (optional for create, update)',
      },
      metadata: {
        type: 'object',
        description: 'Arbitrary metadata (optional for create, update)',
      },
      state: {
        type: 'object',
        description: 'Structured state (optional for create, update)',
      },
      phase: {
        type: ['string', 'null'],
        description: 'Phase name (required for set_phase)',
      },
      role: {
        type: ['string', 'null'],
        description: 'Role name (required for set_role)',
      },
      artifactId: {
        type: 'string',
        description: 'Artifact ID (required for update_artifact)',
      },
      type: {
        type: 'string',
        description: 'Artifact type (required for create_artifact)',
      },
      title: {
        type: 'string',
        description: 'Artifact title (required for create_artifact, optional for update_artifact)',
      },
      status: {
        type: 'string',
        enum: ['draft', 'pending_approval', 'approved', 'rejected', 'superseded'],
        description: 'Artifact status (optional for update_artifact)',
      },
      content: {
        type: 'object',
        description: 'Artifact content (required for create_artifact, optional for update_artifact)',
      },
      approvalId: {
        type: 'string',
        description: 'Approval ID (required for attach_approval_ref)',
      },
      kind: {
        type: 'string',
        description: 'Approval reference kind (required for attach_approval_ref)',
      },
    },
    required: ['action'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      workspace: { type: 'object' },
      workspaces: { type: 'array' },
      artifact: { type: 'object' },
      artifacts: { type: 'array' },
      approvalRef: { type: 'object' },
      approvalRefs: { type: 'array' },
      error: { type: 'string' },
    },
    required: ['success'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createWorkspaceManageHandler(deps: WorkspaceManageDeps): ToolHandler {
  const { workspaceService } = deps;

  return {
    manifest: WORKSPACE_MANAGE_MANIFEST,
    async execute(args: Record<string, unknown>, context: ToolExecutionContext): Promise<unknown> {
      const action = args.action as string;

      // Resolve workspaceId: prefer args, fall back to context
      const resolvedWorkspaceId = (args.workspaceId as string | undefined)
        ?? (context.workspaceId as string | undefined | null)
        ?? undefined;

      switch (action) {
        case 'create': {
          const skillId = args.skillId as string | undefined;
          const name = args.name as string | undefined;
          if (!skillId || !name) {
            return { success: false, error: 'create requires skillId and name' };
          }
          const workspace = await workspaceService.create({
            skillId: skillId as UUIDv7,
            name,
            description: args.description as string | null | undefined,
            metadata: args.metadata as Record<string, unknown> | undefined,
            state: args.state as Record<string, unknown> | undefined,
          });
          return { success: true, workspace };
        }

        case 'list': {
          const skillId = args.skillId as string | undefined;
          if (!skillId) {
            return { success: false, error: 'list requires skillId' };
          }
          const workspaces = await workspaceService.list(skillId as UUIDv7);
          return { success: true, workspaces };
        }

        case 'get': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'get requires workspaceId' };
          }
          const workspace = await workspaceService.get(workspaceId as UUIDv7);
          if (!workspace) {
            return { success: false, error: `Workspace not found: ${workspaceId}` };
          }
          return { success: true, workspace };
        }

        case 'update': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'update requires workspaceId' };
          }
          const patch: Record<string, unknown> = {};
          if (args.name !== undefined) patch.name = args.name;
          if (args.description !== undefined) patch.description = args.description;
          if (args.metadata !== undefined) patch.metadata = args.metadata;
          if (args.state !== undefined) patch.state = args.state;
          const workspace = await workspaceService.update(workspaceId as UUIDv7, patch);
          return { success: true, workspace };
        }

        case 'archive': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'archive requires workspaceId' };
          }
          const workspace = await workspaceService.archive(workspaceId as UUIDv7);
          return { success: true, workspace };
        }

        case 'pause': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'pause requires workspaceId' };
          }
          const workspace = await workspaceService.pause(workspaceId as UUIDv7);
          return { success: true, workspace };
        }

        case 'resume': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'resume requires workspaceId' };
          }
          const workspace = await workspaceService.resume(workspaceId as UUIDv7);
          return { success: true, workspace };
        }

        case 'set_phase': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'set_phase requires workspaceId' };
          }
          const phase = args.phase !== undefined ? (args.phase as string | null) : null;
          const workspace = await workspaceService.setCurrentPhase(workspaceId as UUIDv7, phase);
          return { success: true, workspace };
        }

        case 'set_role': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'set_role requires workspaceId' };
          }
          const role = args.role !== undefined ? (args.role as string | null) : null;
          const workspace = await workspaceService.setCurrentRole(workspaceId as UUIDv7, role);
          return { success: true, workspace };
        }

        case 'list_artifacts': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'list_artifacts requires workspaceId' };
          }
          const artifacts = await workspaceService.listArtifacts(workspaceId as UUIDv7);
          return { success: true, artifacts };
        }

        case 'create_artifact': {
          const workspaceId = resolvedWorkspaceId;
          const skillId = args.skillId as string | undefined;
          const type = args.type as string | undefined;
          const title = args.title as string | undefined;
          const content = args.content as Record<string, unknown> | undefined;
          if (!workspaceId || !skillId || !type || !title || !content) {
            return { success: false, error: 'create_artifact requires workspaceId, skillId, type, title, and content' };
          }
          const artifact = await workspaceService.createArtifact({
            workspaceId: workspaceId as UUIDv7,
            skillId: skillId as UUIDv7,
            type,
            title,
            content,
          });
          return { success: true, artifact };
        }

        case 'update_artifact': {
          const artifactId = args.artifactId as string | undefined;
          if (!artifactId) {
            return { success: false, error: 'update_artifact requires artifactId' };
          }
          const patch: Record<string, unknown> = {};
          if (args.title !== undefined) patch.title = args.title;
          if (args.status !== undefined) patch.status = args.status;
          if (args.content !== undefined) patch.content = args.content;
          const artifact = await workspaceService.updateArtifact(
            artifactId as UUIDv7,
            patch as { title?: string; status?: SkillWorkspaceArtifactStatus; content?: Record<string, unknown> },
          );
          return { success: true, artifact };
        }

        case 'list_approval_refs': {
          const workspaceId = resolvedWorkspaceId;
          if (!workspaceId) {
            return { success: false, error: 'list_approval_refs requires workspaceId' };
          }
          const approvalRefs = await workspaceService.listApprovalRefs(workspaceId as UUIDv7);
          return { success: true, approvalRefs };
        }

        case 'attach_approval_ref': {
          const workspaceId = resolvedWorkspaceId;
          const approvalId = args.approvalId as string | undefined;
          const kind = args.kind as string | undefined;
          if (!workspaceId || !approvalId || !kind) {
            return { success: false, error: 'attach_approval_ref requires workspaceId, approvalId, and kind' };
          }
          const approvalRef = await workspaceService.attachApprovalRef({
            workspaceId: workspaceId as UUIDv7,
            approvalId: approvalId as UUIDv7,
            kind,
          });
          return { success: true, approvalRef };
        }

        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    },
  };
}
