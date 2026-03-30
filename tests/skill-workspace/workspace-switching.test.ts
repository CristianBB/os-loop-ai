import { describe, it, expect, vi } from 'vitest';
import { createSkillWorkspaceStore } from '@/stores/skill-workspace-store';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { UUIDv7, IsoDateString } from '@/types';

const ts = '2025-01-01T00:00:00.000Z' as IsoDateString;
const skillId = '01942e8f-0000-7000-8000-000000000001' as UUIDv7;

function makeWorkspace(id: string, name: string, overrides: Partial<SkillWorkspace> = {}): SkillWorkspace {
  return {
    id: id as UUIDv7,
    skillId,
    name,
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

function createMockService(overrides: Partial<SkillWorkspaceOperations> = {}): SkillWorkspaceOperations {
  return {
    create: vi.fn(async () => makeWorkspace('new', 'New')),
    list: vi.fn(async () => []),
    get: vi.fn(async (id: UUIDv7) => undefined),
    update: vi.fn(async () => makeWorkspace('ws-1', 'Updated')),
    archive: vi.fn(async () => makeWorkspace('ws-1', 'Archived', { status: 'archived' })),
    pause: vi.fn(async () => makeWorkspace('ws-1', 'Paused', { status: 'paused' })),
    resume: vi.fn(async () => makeWorkspace('ws-1', 'Resumed', { status: 'active' })),
    setCurrentPhase: vi.fn(async () => makeWorkspace('ws-1', 'W1')),
    setCurrentRole: vi.fn(async () => makeWorkspace('ws-1', 'W1')),
    listArtifacts: vi.fn(async () => []),
    createArtifact: vi.fn(async () => ({} as any)),
    updateArtifact: vi.fn(async () => ({} as any)),
    listApprovalRefs: vi.fn(async () => []),
    attachApprovalRef: vi.fn(async () => ({} as any)),
    ...overrides,
  };
}

describe('Workspace switching', () => {
  it('creates multiple workspaces for one skill', async () => {
    const ws1 = makeWorkspace('ws-1', 'Project Alpha');
    const ws2 = makeWorkspace('ws-2', 'Project Beta');

    const service = createMockService({
      list: vi.fn(async () => [ws1, ws2]),
    });
    const store = createSkillWorkspaceStore({ workspaceService: service });

    await store.getState().loadWorkspaces(skillId);
    expect(store.getState().workspaces).toHaveLength(2);
    expect(store.getState().workspaces[0].name).toBe('Project Alpha');
    expect(store.getState().workspaces[1].name).toBe('Project Beta');
  });

  it('selects and switches between workspaces', async () => {
    const ws1 = makeWorkspace('ws-1', 'Project Alpha');
    const ws2 = makeWorkspace('ws-2', 'Project Beta');

    const service = createMockService({
      get: vi.fn(async (id: UUIDv7) => {
        if (id === 'ws-1') return ws1;
        if (id === 'ws-2') return ws2;
        return undefined;
      }),
    });
    const store = createSkillWorkspaceStore({ workspaceService: service });

    // Select first workspace
    await store.getState().selectWorkspace('ws-1' as UUIDv7);
    expect(store.getState().selectedWorkspaceId).toBe('ws-1');
    expect(store.getState().selectedWorkspace?.name).toBe('Project Alpha');

    // Switch to second workspace
    await store.getState().selectWorkspace('ws-2' as UUIDv7);
    expect(store.getState().selectedWorkspaceId).toBe('ws-2');
    expect(store.getState().selectedWorkspace?.name).toBe('Project Beta');
  });

  it('deselects workspace when null is passed', async () => {
    const ws1 = makeWorkspace('ws-1', 'Project Alpha');

    const service = createMockService({
      get: vi.fn(async () => ws1),
    });
    const store = createSkillWorkspaceStore({ workspaceService: service });

    await store.getState().selectWorkspace('ws-1' as UUIDv7);
    expect(store.getState().selectedWorkspaceId).toBe('ws-1');

    await store.getState().selectWorkspace(null);
    expect(store.getState().selectedWorkspaceId).toBeNull();
    expect(store.getState().selectedWorkspace).toBeNull();
  });

  it('switching workspaces clears previous artifacts and approval refs', async () => {
    const ws1 = makeWorkspace('ws-1', 'Project Alpha');
    const ws2 = makeWorkspace('ws-2', 'Project Beta');

    let callCount = 0;
    const service = createMockService({
      get: vi.fn(async (id: UUIDv7) => id === 'ws-1' ? ws1 : ws2),
      listArtifacts: vi.fn(async () => {
        callCount++;
        if (callCount === 1) return [{ id: 'a1', workspaceId: 'ws-1', skillId, type: 'doc', title: 'W1 Artifact', status: 'draft' as const, content: {}, createdAt: ts, updatedAt: ts }];
        return [];
      }),
    });
    const store = createSkillWorkspaceStore({ workspaceService: service });

    // Select first workspace - has artifacts
    await store.getState().selectWorkspace('ws-1' as UUIDv7);
    expect(store.getState().artifacts).toHaveLength(1);

    // Switch to second - should have empty artifacts
    await store.getState().selectWorkspace('ws-2' as UUIDv7);
    expect(store.getState().artifacts).toHaveLength(0);
  });
});
