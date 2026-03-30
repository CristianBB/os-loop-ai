import { describe, it, expect } from 'vitest';
import {
  createWorkspaceManageHandler,
  WORKSPACE_MANAGE_MANIFEST,
} from '@/lib/tools/handlers/runtime/workspace-manage';
import { validateManifest } from '@/lib/tools/validate-manifest';
import type { UUIDv7 } from '@/types';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type {
  SkillWorkspace,
  SkillWorkspaceArtifact,
  SkillWorkspaceApprovalRef,
} from '@/types/skill-workspace';
import type { IsoDateString } from '@/types';

const context = {
  runId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
};

const ts = '2025-01-01T00:00:00.000Z' as IsoDateString;

function makeWorkspace(overrides: Partial<SkillWorkspace> = {}): SkillWorkspace {
  return {
    id: '01942e8f-8e3a-7000-8000-100000000001' as UUIDv7,
    skillId: '01942e8f-8e3a-7000-8000-200000000001' as UUIDv7,
    name: 'Test Workspace',
    description: null,
    status: 'active',
    metadata: {},
    state: {},
    currentPhase: null,
    currentRole: null,
    lockVersion: 0,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeArtifact(overrides: Partial<SkillWorkspaceArtifact> = {}): SkillWorkspaceArtifact {
  return {
    id: '01942e8f-8e3a-7000-8000-300000000001' as UUIDv7,
    workspaceId: '01942e8f-8e3a-7000-8000-100000000001' as UUIDv7,
    skillId: '01942e8f-8e3a-7000-8000-200000000001' as UUIDv7,
    type: 'document',
    title: 'Test Artifact',
    status: 'draft',
    content: { body: 'hello' },
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeApprovalRef(overrides: Partial<SkillWorkspaceApprovalRef> = {}): SkillWorkspaceApprovalRef {
  return {
    id: '01942e8f-8e3a-7000-8000-400000000001' as UUIDv7,
    workspaceId: '01942e8f-8e3a-7000-8000-100000000001' as UUIDv7,
    approvalId: '01942e8f-8e3a-7000-8000-500000000001' as UUIDv7,
    kind: 'artifact_publish',
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function createMockService(overrides: Partial<SkillWorkspaceOperations> = {}): SkillWorkspaceOperations {
  const ws = makeWorkspace();
  const artifact = makeArtifact();
  const ref = makeApprovalRef();

  return {
    create: async () => ws,
    list: async () => [ws],
    get: async () => ws,
    update: async () => ws,
    archive: async () => ({ ...ws, status: 'archived' }),
    pause: async () => ({ ...ws, status: 'paused' }),
    resume: async () => ({ ...ws, status: 'active' }),
    setCurrentPhase: async (_id, phase) => ({ ...ws, currentPhase: phase }),
    setCurrentRole: async (_id, role) => ({ ...ws, currentRole: role }),
    listArtifacts: async () => [artifact],
    createArtifact: async () => artifact,
    updateArtifact: async () => artifact,
    listApprovalRefs: async () => [ref],
    attachApprovalRef: async () => ref,
    ...overrides,
  };
}

describe('workspace_manage tool', () => {
  it('has a valid manifest', () => {
    const result = validateManifest(WORKSPACE_MANAGE_MANIFEST);
    expect(result.valid).toBe(true);
  });

  it('requires no permissions', () => {
    expect(WORKSPACE_MANAGE_MANIFEST.permissions).toHaveLength(0);
    expect(WORKSPACE_MANAGE_MANIFEST.networkRequirements).toHaveLength(0);
  });

  describe('create', () => {
    it('creates a workspace with required params', async () => {
      const created = makeWorkspace({ name: 'New WS' });
      const handler = createWorkspaceManageHandler({
        workspaceService: createMockService({ create: async () => created }),
      });
      const result = (await handler.execute(
        { action: 'create', skillId: 'skill-1', name: 'New WS' },
        context,
      )) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.name).toBe('New WS');
    });

    it('returns error when skillId is missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'create', name: 'WS' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
      expect(result.error).toContain('skillId');
    });

    it('returns error when name is missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'create', skillId: 'skill-1' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
      expect(result.error).toContain('name');
    });
  });

  describe('list', () => {
    it('lists workspaces by skillId', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'list', skillId: 'skill-1' }, context)) as { success: boolean; workspaces: SkillWorkspace[] };
      expect(result.success).toBe(true);
      expect(result.workspaces).toHaveLength(1);
    });

    it('returns error when skillId is missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'list' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
    });
  });

  describe('get', () => {
    it('gets a workspace by id', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'get', workspaceId: 'ws-1' }, context)) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace).toBeDefined();
    });

    it('returns not found when workspace does not exist', async () => {
      const handler = createWorkspaceManageHandler({
        workspaceService: createMockService({ get: async () => undefined }),
      });
      const result = (await handler.execute({ action: 'get', workspaceId: 'ws-1' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('returns error when workspaceId is missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'get' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
    });
  });

  describe('update', () => {
    it('updates a workspace', async () => {
      const updated = makeWorkspace({ name: 'Updated' });
      const handler = createWorkspaceManageHandler({
        workspaceService: createMockService({ update: async () => updated }),
      });
      const result = (await handler.execute(
        { action: 'update', workspaceId: 'ws-1', name: 'Updated' },
        context,
      )) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.name).toBe('Updated');
    });

    it('returns error when workspaceId is missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'update', name: 'X' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
    });
  });

  describe('archive', () => {
    it('archives a workspace', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'archive', workspaceId: 'ws-1' }, context)) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.status).toBe('archived');
    });
  });

  describe('pause', () => {
    it('pauses a workspace', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'pause', workspaceId: 'ws-1' }, context)) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.status).toBe('paused');
    });
  });

  describe('resume', () => {
    it('resumes a workspace', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'resume', workspaceId: 'ws-1' }, context)) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.status).toBe('active');
    });
  });

  describe('set_phase', () => {
    it('sets current phase', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'set_phase', workspaceId: 'ws-1', phase: 'planning' },
        context,
      )) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.currentPhase).toBe('planning');
    });

    it('clears phase when null', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'set_phase', workspaceId: 'ws-1', phase: null },
        context,
      )) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.currentPhase).toBeNull();
    });
  });

  describe('set_role', () => {
    it('sets current role', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'set_role', workspaceId: 'ws-1', role: 'reviewer' },
        context,
      )) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.currentRole).toBe('reviewer');
    });
  });

  describe('list_artifacts', () => {
    it('lists artifacts for a workspace', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'list_artifacts', workspaceId: 'ws-1' },
        context,
      )) as { success: boolean; artifacts: SkillWorkspaceArtifact[] };
      expect(result.success).toBe(true);
      expect(result.artifacts).toHaveLength(1);
    });
  });

  describe('create_artifact', () => {
    it('creates an artifact', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        {
          action: 'create_artifact',
          workspaceId: 'ws-1',
          skillId: 'skill-1',
          type: 'document',
          title: 'My Doc',
          content: { body: 'content' },
        },
        context,
      )) as { success: boolean; artifact: SkillWorkspaceArtifact };
      expect(result.success).toBe(true);
      expect(result.artifact).toBeDefined();
    });

    it('returns error when required params are missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'create_artifact', workspaceId: 'ws-1' },
        context,
      )) as { success: boolean; error: string };
      expect(result.success).toBe(false);
    });
  });

  describe('update_artifact', () => {
    it('updates an artifact', async () => {
      const updated = makeArtifact({ status: 'approved' });
      const handler = createWorkspaceManageHandler({
        workspaceService: createMockService({ updateArtifact: async () => updated }),
      });
      const result = (await handler.execute(
        { action: 'update_artifact', artifactId: 'art-1', status: 'approved' },
        context,
      )) as { success: boolean; artifact: SkillWorkspaceArtifact };
      expect(result.success).toBe(true);
      expect(result.artifact.status).toBe('approved');
    });

    it('returns error when artifactId is missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'update_artifact', status: 'approved' },
        context,
      )) as { success: boolean; error: string };
      expect(result.success).toBe(false);
    });
  });

  describe('list_approval_refs', () => {
    it('lists approval refs for a workspace', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'list_approval_refs', workspaceId: 'ws-1' },
        context,
      )) as { success: boolean; approvalRefs: SkillWorkspaceApprovalRef[] };
      expect(result.success).toBe(true);
      expect(result.approvalRefs).toHaveLength(1);
    });
  });

  describe('attach_approval_ref', () => {
    it('attaches an approval ref', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        {
          action: 'attach_approval_ref',
          workspaceId: 'ws-1',
          approvalId: 'appr-1',
          kind: 'artifact_publish',
        },
        context,
      )) as { success: boolean; approvalRef: SkillWorkspaceApprovalRef };
      expect(result.success).toBe(true);
      expect(result.approvalRef).toBeDefined();
    });

    it('returns error when required params are missing', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute(
        { action: 'attach_approval_ref', workspaceId: 'ws-1' },
        context,
      )) as { success: boolean; error: string };
      expect(result.success).toBe(false);
    });
  });

  describe('unknown action', () => {
    it('returns error for unknown action', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'destroy' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown action');
    });
  });

  describe('context workspaceId fallback', () => {
    it('uses context.workspaceId when args.workspaceId is missing for get', async () => {
      const ws = makeWorkspace();
      const service = createMockService({ get: async () => ws });
      const handler = createWorkspaceManageHandler({ workspaceService: service });
      const contextWithWs = { ...context, workspaceId: ws.id };
      const result = (await handler.execute({ action: 'get' }, contextWithWs)) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.id).toBe(ws.id);
    });

    it('prefers args.workspaceId over context.workspaceId', async () => {
      const ws = makeWorkspace({ id: '01942e8f-8e3a-7000-8000-100000000099' as UUIDv7 });
      const service = createMockService({ get: async () => ws });
      const handler = createWorkspaceManageHandler({ workspaceService: service });
      const contextWithWs = { ...context, workspaceId: '01942e8f-8e3a-7000-8000-100000000001' as UUIDv7 };
      const result = (await handler.execute(
        { action: 'get', workspaceId: ws.id },
        contextWithWs,
      )) as { success: boolean; workspace: SkillWorkspace };
      expect(result.success).toBe(true);
      expect(result.workspace.id).toBe(ws.id);
    });

    it('uses context.workspaceId for list_artifacts when args.workspaceId is missing', async () => {
      const artifact = makeArtifact();
      const service = createMockService({ listArtifacts: async () => [artifact] });
      const handler = createWorkspaceManageHandler({ workspaceService: service });
      const contextWithWs = { ...context, workspaceId: '01942e8f-8e3a-7000-8000-100000000001' as UUIDv7 };
      const result = (await handler.execute({ action: 'list_artifacts' }, contextWithWs)) as { success: boolean; artifacts: SkillWorkspaceArtifact[] };
      expect(result.success).toBe(true);
      expect(result.artifacts).toHaveLength(1);
    });

    it('still errors when neither args nor context provide workspaceId', async () => {
      const handler = createWorkspaceManageHandler({ workspaceService: createMockService() });
      const result = (await handler.execute({ action: 'get' }, context)) as { success: boolean; error: string };
      expect(result.success).toBe(false);
      expect(result.error).toContain('workspaceId');
    });
  });
});
