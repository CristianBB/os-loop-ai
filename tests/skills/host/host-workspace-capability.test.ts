import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHostWorkspace } from '@/lib/skills/host/host-workspace-capability';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { SkillWorkspace, SkillWorkspaceArtifact } from '@/types/skill-workspace';
import type { UUIDv7 } from '@/types/common';

function stubWorkspace(overrides: Partial<SkillWorkspace> = {}): SkillWorkspace {
  return {
    id: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '01942e8f-0000-7000-8000-000000000002' as UUIDv7,
    name: 'Test Workspace',
    description: null,
    status: 'active',
    metadata: {},
    state: { counter: 42 },
    currentPhase: null,
    currentRole: null,
    lockVersion: 0,
    createdAt: '2026-03-28T00:00:00.000Z' as never,
    updatedAt: '2026-03-28T00:00:00.000Z' as never,
    ...overrides,
  };
}

function stubArtifact(overrides: Partial<SkillWorkspaceArtifact> = {}): SkillWorkspaceArtifact {
  return {
    id: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
    workspaceId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    skillId: '01942e8f-0000-7000-8000-000000000002' as UUIDv7,
    type: 'report',
    title: 'Test Artifact',
    status: 'draft',
    content: { body: 'hello' },
    createdAt: '2026-03-28T00:00:00.000Z' as never,
    updatedAt: '2026-03-28T00:00:00.000Z' as never,
    ...overrides,
  };
}

function createMockService(): SkillWorkspaceOperations {
  return {
    create: vi.fn(),
    list: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    setCurrentPhase: vi.fn(),
    setCurrentRole: vi.fn(),
    listArtifacts: vi.fn(),
    createArtifact: vi.fn(),
    updateArtifact: vi.fn(),
    listApprovalRefs: vi.fn(),
    attachApprovalRef: vi.fn(),
  };
}

const WORKSPACE_ID = '01942e8f-0000-7000-8000-000000000001' as UUIDv7;
const SKILL_ID = '01942e8f-0000-7000-8000-000000000002' as UUIDv7;

describe('createHostWorkspace', () => {
  let service: SkillWorkspaceOperations;

  beforeEach(() => {
    service = createMockService();
  });

  it('returns an object with all host workspace methods', () => {
    const host = createHostWorkspace({ service, workspaceId: WORKSPACE_ID, skillId: SKILL_ID });
    expect(typeof host.getState).toBe('function');
    expect(typeof host.setState).toBe('function');
    expect(typeof host.createArtifact).toBe('function');
    expect(typeof host.updateArtifact).toBe('function');
    expect(typeof host.listArtifacts).toBe('function');
    expect(typeof host.setPhase).toBe('function');
    expect(typeof host.setRole).toBe('function');
    expect(typeof host.attachApprovalRef).toBe('function');
  });

  describe('getState', () => {
    it('returns the workspace state from the service', async () => {
      const ws = stubWorkspace({ state: { notes: [{ id: '1', text: 'hello' }] } });
      vi.mocked(service.get).mockResolvedValue(ws);

      const host = createHostWorkspace({ service, workspaceId: WORKSPACE_ID, skillId: SKILL_ID });
      const result = await host.getState();

      expect(service.get).toHaveBeenCalledWith(WORKSPACE_ID);
      expect(result).toEqual({ notes: [{ id: '1', text: 'hello' }] });
    });

    it('returns empty object when workspace not found', async () => {
      vi.mocked(service.get).mockResolvedValue(undefined);

      const host = createHostWorkspace({ service, workspaceId: WORKSPACE_ID, skillId: SKILL_ID });
      const result = await host.getState();

      expect(result).toEqual({});
    });
  });

  describe('setState', () => {
    it('delegates to service.update with the new state', async () => {
      const updated = stubWorkspace({ state: { count: 7 } });
      vi.mocked(service.update).mockResolvedValue(updated);

      const host = createHostWorkspace({ service, workspaceId: WORKSPACE_ID, skillId: SKILL_ID });
      await host.setState({ count: 7 });

      expect(service.update).toHaveBeenCalledWith(WORKSPACE_ID, { state: { count: 7 } });
    });
  });

  describe('createArtifact', () => {
    it('delegates to service.createArtifact and returns { id }', async () => {
      const artifact = stubArtifact();
      vi.mocked(service.createArtifact).mockResolvedValue(artifact);

      const host = createHostWorkspace({ service, workspaceId: WORKSPACE_ID, skillId: SKILL_ID });
      const result = await host.createArtifact({
        type: 'report',
        title: 'Test Artifact',
        content: { body: 'hello' },
      });

      expect(service.createArtifact).toHaveBeenCalledWith({
        workspaceId: WORKSPACE_ID,
        skillId: SKILL_ID,
        type: 'report',
        title: 'Test Artifact',
        content: { body: 'hello' },
        parentArtifactId: null,
        createdByRole: null,
        createdByRunId: null,
      });
      expect(result).toEqual({ id: artifact.id });
    });
  });

  describe('setPhase', () => {
    it('delegates to service.setCurrentPhase', async () => {
      const ws = stubWorkspace({ currentPhase: 'planning' });
      vi.mocked(service.setCurrentPhase).mockResolvedValue(ws);

      const host = createHostWorkspace({ service, workspaceId: WORKSPACE_ID, skillId: SKILL_ID });
      await host.setPhase('planning');

      expect(service.setCurrentPhase).toHaveBeenCalledWith(WORKSPACE_ID, 'planning');
    });
  });
});
