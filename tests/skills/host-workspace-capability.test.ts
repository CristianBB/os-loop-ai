import { describe, it, expect, vi } from 'vitest';
import { createHostWorkspace } from '@/lib/skills/host/host-workspace-capability';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { UUIDv7 } from '@/types';

const workspaceId = '0191a1b2-0001-7000-8000-000000000001' as UUIDv7;
const skillId = '0191a1b2-0002-7000-8000-000000000002' as UUIDv7;
const runId = '0191a1b2-0003-7000-8000-000000000003' as UUIDv7;

function makeMockService(): SkillWorkspaceOperations {
  return {
    create: vi.fn(),
    list: vi.fn(),
    get: vi.fn().mockResolvedValue({ state: { foo: 'bar' } }),
    update: vi.fn(),
    archive: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    setCurrentPhase: vi.fn(),
    setCurrentRole: vi.fn(),
    listArtifacts: vi.fn().mockResolvedValue([
      {
        id: 'art-1',
        workspaceId,
        skillId,
        type: 'report',
        title: 'Draft Report',
        status: 'draft',
        content: {},
        parentArtifactId: null,
        version: 1,
        createdByRunId: null,
        createdByRole: null,
        createdAt: '2026-03-29T00:00:00.000Z',
        updatedAt: '2026-03-29T00:00:00.000Z',
      },
    ]),
    createArtifact: vi.fn().mockResolvedValue({ id: 'art-new' }),
    updateArtifact: vi.fn().mockResolvedValue({ id: 'art-1' }),
    listApprovalRefs: vi.fn().mockResolvedValue([]),
    attachApprovalRef: vi.fn().mockResolvedValue({ id: 'apr-1' }),
  };
}

describe('createHostWorkspace', () => {
  describe('createArtifact', () => {
    it('forwards createdByRole and parentArtifactId to service', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId, runId });

      await host.createArtifact({
        type: 'report',
        title: 'Analysis',
        content: { text: 'hello' },
        createdByRole: 'researcher',
        parentArtifactId: 'art-parent',
      });

      expect(service.createArtifact).toHaveBeenCalledWith({
        workspaceId,
        skillId,
        type: 'report',
        title: 'Analysis',
        content: { text: 'hello' },
        createdByRole: 'researcher',
        parentArtifactId: 'art-parent',
        createdByRunId: runId,
      });
    });

    it('auto-populates createdByRunId from deps.runId', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId, runId });

      await host.createArtifact({
        type: 'doc',
        title: 'Doc',
        content: {},
      });

      expect(service.createArtifact).toHaveBeenCalledWith(
        expect.objectContaining({ createdByRunId: runId }),
      );
    });

    it('works without runId (createdByRunId is null)', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      await host.createArtifact({
        type: 'doc',
        title: 'Doc',
        content: {},
      });

      expect(service.createArtifact).toHaveBeenCalledWith(
        expect.objectContaining({ createdByRunId: null }),
      );
    });
  });

  describe('updateArtifact', () => {
    it('delegates to service.updateArtifact', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      await host.updateArtifact('art-1', { title: 'Updated', status: 'approved' });

      expect(service.updateArtifact).toHaveBeenCalledWith('art-1', {
        title: 'Updated',
        status: 'approved',
      });
    });
  });

  describe('listArtifacts', () => {
    it('delegates to service.listArtifacts and returns summary shape', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      const result = await host.listArtifacts();

      expect(service.listArtifacts).toHaveBeenCalledWith(workspaceId);
      expect(result).toEqual([
        { id: 'art-1', type: 'report', title: 'Draft Report', status: 'draft', version: 1 },
      ]);
    });
  });

  describe('setRole', () => {
    it('delegates to service.setCurrentRole', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      await host.setRole('editor');

      expect(service.setCurrentRole).toHaveBeenCalledWith(workspaceId, 'editor');
    });
  });

  describe('attachApprovalRef', () => {
    it('delegates to service.attachApprovalRef', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      await host.attachApprovalRef('approval-123', 'artifact_review');

      expect(service.attachApprovalRef).toHaveBeenCalledWith({
        workspaceId,
        approvalId: 'approval-123',
        kind: 'artifact_review',
      });
    });
  });

  describe('existing methods', () => {
    it('getState returns workspace state', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      const state = await host.getState();
      expect(state).toEqual({ foo: 'bar' });
    });

    it('setState delegates to service.update', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      await host.setState({ updated: true });
      expect(service.update).toHaveBeenCalledWith(workspaceId, { state: { updated: true } });
    });

    it('setPhase delegates to service.setCurrentPhase', async () => {
      const service = makeMockService();
      const host = createHostWorkspace({ service, workspaceId, skillId });

      await host.setPhase('build');
      expect(service.setCurrentPhase).toHaveBeenCalledWith(workspaceId, 'build');
    });
  });
});
