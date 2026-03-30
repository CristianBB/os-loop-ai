import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSkillWorkspaceStore } from '@/stores/skill-workspace-store';
import type { SkillWorkspaceStoreState } from '@/stores/skill-workspace-store';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { SkillWorkspace, SkillWorkspaceArtifact, SkillWorkspaceApprovalRef } from '@/types/skill-workspace';
import type { UUIDv7, IsoDateString } from '@/types';

const ts = '2025-01-01T00:00:00.000Z' as IsoDateString;
const skillId = '01942e8f-0000-7000-8000-000000000001' as UUIDv7;

function makeWorkspace(overrides: Partial<SkillWorkspace> = {}): SkillWorkspace {
  return {
    id: '01942e8f-0000-7000-8000-000000000010' as UUIDv7,
    skillId,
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
    id: '01942e8f-0000-7000-8000-000000000020' as UUIDv7,
    workspaceId: '01942e8f-0000-7000-8000-000000000010' as UUIDv7,
    skillId,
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
    id: '01942e8f-0000-7000-8000-000000000030' as UUIDv7,
    workspaceId: '01942e8f-0000-7000-8000-000000000010' as UUIDv7,
    approvalId: '01942e8f-0000-7000-8000-000000000040' as UUIDv7,
    kind: 'artifact_review',
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function createMockService(overrides: Partial<SkillWorkspaceOperations> = {}): SkillWorkspaceOperations {
  return {
    create: vi.fn(async () => makeWorkspace()),
    list: vi.fn(async () => []),
    get: vi.fn(async () => undefined),
    update: vi.fn(async () => makeWorkspace()),
    archive: vi.fn(async () => makeWorkspace({ status: 'archived' })),
    pause: vi.fn(async () => makeWorkspace({ status: 'paused' })),
    resume: vi.fn(async () => makeWorkspace({ status: 'active' })),
    setCurrentPhase: vi.fn(async () => makeWorkspace()),
    setCurrentRole: vi.fn(async () => makeWorkspace()),
    listArtifacts: vi.fn(async () => []),
    createArtifact: vi.fn(async () => makeArtifact()),
    updateArtifact: vi.fn(async () => makeArtifact()),
    listApprovalRefs: vi.fn(async () => []),
    attachApprovalRef: vi.fn(async () => makeApprovalRef()),
    ...overrides,
  };
}

describe('SkillWorkspaceStore', () => {
  let store: ReturnType<typeof createSkillWorkspaceStore>;

  beforeEach(() => {
    store = createSkillWorkspaceStore({ workspaceService: createMockService() });
  });

  it('initializes with empty state', () => {
    const state = store.getState();
    expect(state.workspaces).toEqual([]);
    expect(state.selectedWorkspaceId).toBeNull();
    expect(state.selectedWorkspace).toBeNull();
    expect(state.artifacts).toEqual([]);
    expect(state.approvalRefs).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  describe('loadWorkspaces', () => {
    it('loads workspaces for a skill', async () => {
      const ws = makeWorkspace();
      const service = createMockService({ list: vi.fn(async () => [ws]) });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().loadWorkspaces(skillId);
      expect(store.getState().workspaces).toHaveLength(1);
      expect(store.getState().workspaces[0].name).toBe('Test Workspace');
      expect(store.getState().activeSkillId).toBe(skillId);
      expect(store.getState().loading).toBe(false);
    });

    it('sets loading state during load', async () => {
      let resolveList: (value: SkillWorkspace[]) => void;
      const service = createMockService({
        list: vi.fn(() => new Promise<SkillWorkspace[]>((resolve) => { resolveList = resolve; })),
      });
      store = createSkillWorkspaceStore({ workspaceService: service });

      const promise = store.getState().loadWorkspaces(skillId);
      expect(store.getState().loading).toBe(true);
      resolveList!([]);
      await promise;
      expect(store.getState().loading).toBe(false);
    });

    it('sets error on failure', async () => {
      const service = createMockService({
        list: vi.fn(async () => { throw new Error('DB error'); }),
      });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().loadWorkspaces(skillId);
      expect(store.getState().error).toBe('DB error');
      expect(store.getState().loading).toBe(false);
    });
  });

  describe('selectWorkspace', () => {
    it('selects a workspace and loads its artifacts and approval refs', async () => {
      const ws = makeWorkspace();
      const artifact = makeArtifact();
      const ref = makeApprovalRef();
      const service = createMockService({
        get: vi.fn(async () => ws),
        listArtifacts: vi.fn(async () => [artifact]),
        listApprovalRefs: vi.fn(async () => [ref]),
      });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().selectWorkspace(ws.id);
      expect(store.getState().selectedWorkspaceId).toBe(ws.id);
      expect(store.getState().selectedWorkspace).toEqual(ws);
      expect(store.getState().artifacts).toHaveLength(1);
      expect(store.getState().approvalRefs).toHaveLength(1);
    });

    it('clears selection when null is passed', async () => {
      const ws = makeWorkspace();
      const service = createMockService({ get: vi.fn(async () => ws) });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().selectWorkspace(ws.id);
      await store.getState().selectWorkspace(null);
      expect(store.getState().selectedWorkspaceId).toBeNull();
      expect(store.getState().selectedWorkspace).toBeNull();
      expect(store.getState().artifacts).toEqual([]);
      expect(store.getState().approvalRefs).toEqual([]);
    });
  });

  describe('createWorkspace', () => {
    it('creates and adds workspace to the list', async () => {
      const ws = makeWorkspace();
      const service = createMockService({ create: vi.fn(async () => ws) });
      store = createSkillWorkspaceStore({ workspaceService: service });

      const created = await store.getState().createWorkspace({ skillId, name: 'New WS' });
      expect(created.id).toBe(ws.id);
      expect(store.getState().workspaces).toContainEqual(ws);
    });
  });

  describe('archiveWorkspace', () => {
    it('updates workspace status in the list', async () => {
      const ws = makeWorkspace();
      const archived = makeWorkspace({ status: 'archived' });
      const service = createMockService({
        list: vi.fn(async () => [ws]),
        archive: vi.fn(async () => archived),
      });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().loadWorkspaces(skillId);
      await store.getState().archiveWorkspace(ws.id);
      expect(store.getState().workspaces[0].status).toBe('archived');
    });
  });

  describe('pauseWorkspace', () => {
    it('updates workspace status to paused', async () => {
      const ws = makeWorkspace();
      const paused = makeWorkspace({ status: 'paused' });
      const service = createMockService({
        list: vi.fn(async () => [ws]),
        pause: vi.fn(async () => paused),
      });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().loadWorkspaces(skillId);
      await store.getState().pauseWorkspace(ws.id);
      expect(store.getState().workspaces[0].status).toBe('paused');
    });
  });

  describe('resumeWorkspace', () => {
    it('updates workspace status to active', async () => {
      const ws = makeWorkspace({ status: 'paused' });
      const resumed = makeWorkspace({ status: 'active' });
      const service = createMockService({
        list: vi.fn(async () => [ws]),
        resume: vi.fn(async () => resumed),
      });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().loadWorkspaces(skillId);
      await store.getState().resumeWorkspace(ws.id);
      expect(store.getState().workspaces[0].status).toBe('active');
    });
  });

  describe('loadArtifacts', () => {
    it('loads artifacts for a workspace', async () => {
      const artifact = makeArtifact();
      const service = createMockService({ listArtifacts: vi.fn(async () => [artifact]) });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().loadArtifacts('01942e8f-0000-7000-8000-000000000010' as UUIDv7);
      expect(store.getState().artifacts).toHaveLength(1);
    });
  });

  describe('loadApprovalRefs', () => {
    it('loads approval refs for a workspace', async () => {
      const ref = makeApprovalRef();
      const service = createMockService({ listApprovalRefs: vi.fn(async () => [ref]) });
      store = createSkillWorkspaceStore({ workspaceService: service });

      await store.getState().loadApprovalRefs('01942e8f-0000-7000-8000-000000000010' as UUIDv7);
      expect(store.getState().approvalRefs).toHaveLength(1);
    });
  });
});
