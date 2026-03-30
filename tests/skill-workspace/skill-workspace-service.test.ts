import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillWorkspaceRepository } from '@/lib/db/repositories/skill-workspace.repository';
import { DexieSkillWorkspaceArtifactRepository } from '@/lib/db/repositories/skill-workspace-artifact.repository';
import { DexieSkillWorkspaceApprovalRefRepository } from '@/lib/db/repositories/skill-workspace-approval-ref.repository';
import { SkillWorkspaceService } from '@/lib/skill-workspace/skill-workspace-service';
import type { IsoDateString, UUIDv7 } from '@/types';

describe('SkillWorkspaceService', () => {
  let db: AppDatabase;
  let service: SkillWorkspaceService;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    service = new SkillWorkspaceService(
      new DexieSkillWorkspaceRepository(db.skillWorkspaces),
      new DexieSkillWorkspaceArtifactRepository(db.skillWorkspaceArtifacts),
      new DexieSkillWorkspaceApprovalRefRepository(db.skillWorkspaceApprovalRefs),
    );
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const skillId = makeId(100);

  describe('workspace CRUD', () => {
    it('create produces a workspace with correct defaults', async () => {
      const ws = await service.create({ skillId, name: 'My Project' });
      expect(ws.id).toBeDefined();
      expect(ws.skillId).toBe(skillId);
      expect(ws.name).toBe('My Project');
      expect(ws.description).toBeNull();
      expect(ws.status).toBe('active');
      expect(ws.metadata).toEqual({});
      expect(ws.state).toEqual({});
      expect(ws.currentPhase).toBeNull();
      expect(ws.currentRole).toBeNull();
      expect(ws.createdAt).toBeDefined();
      expect(ws.updatedAt).toBe(ws.createdAt);
    });

    it('create respects optional params', async () => {
      const ws = await service.create({
        skillId,
        name: 'Custom WS',
        description: 'A description',
        metadata: { env: 'prod' },
        state: { step: 1 },
      });
      expect(ws.description).toBe('A description');
      expect(ws.metadata).toEqual({ env: 'prod' });
      expect(ws.state).toEqual({ step: 1 });
    });

    it('list returns workspaces for a skill', async () => {
      await service.create({ skillId, name: 'ws-1' });
      await service.create({ skillId, name: 'ws-2' });
      await service.create({ skillId: makeId(200), name: 'ws-other' });

      const results = await service.list(skillId);
      expect(results).toHaveLength(2);
    });

    it('get returns undefined for nonexistent workspace', async () => {
      const result = await service.get(makeId(999));
      expect(result).toBeUndefined();
    });

    it('get returns an existing workspace', async () => {
      const ws = await service.create({ skillId, name: 'test' });
      const result = await service.get(ws.id);
      expect(result).toBeDefined();
      expect(result!.name).toBe('test');
    });

    it('update mutates name, description, metadata, state', async () => {
      const ws = await service.create({ skillId, name: 'original' });
      const updated = await service.update(ws.id, {
        name: 'renamed',
        description: 'new desc',
        metadata: { key: 'val' },
        state: { count: 42 },
      });
      expect(updated.name).toBe('renamed');
      expect(updated.description).toBe('new desc');
      expect(updated.metadata).toEqual({ key: 'val' });
      expect(updated.state).toEqual({ count: 42 });
      expect(updated.updatedAt).not.toBe(ws.createdAt);
    });

    it('update throws for nonexistent workspace', async () => {
      await expect(service.update(makeId(999), { name: 'x' })).rejects.toThrow('SkillWorkspace not found');
    });
  });

  describe('status transitions', () => {
    it('archive sets status to archived', async () => {
      const ws = await service.create({ skillId, name: 'to-archive' });
      const archived = await service.archive(ws.id);
      expect(archived.status).toBe('archived');
    });

    it('pause sets status to paused', async () => {
      const ws = await service.create({ skillId, name: 'to-pause' });
      const paused = await service.pause(ws.id);
      expect(paused.status).toBe('paused');
    });

    it('resume sets status back to active', async () => {
      const ws = await service.create({ skillId, name: 'to-resume' });
      await service.pause(ws.id);
      const resumed = await service.resume(ws.id);
      expect(resumed.status).toBe('active');
    });
  });

  describe('phase and role', () => {
    it('setCurrentPhase updates the phase', async () => {
      const ws = await service.create({ skillId, name: 'phased' });
      const updated = await service.setCurrentPhase(ws.id, 'planning');
      expect(updated.currentPhase).toBe('planning');
    });

    it('setCurrentPhase clears to null', async () => {
      const ws = await service.create({ skillId, name: 'phased' });
      await service.setCurrentPhase(ws.id, 'planning');
      const cleared = await service.setCurrentPhase(ws.id, null);
      expect(cleared.currentPhase).toBeNull();
    });

    it('setCurrentRole updates the role', async () => {
      const ws = await service.create({ skillId, name: 'roled' });
      const updated = await service.setCurrentRole(ws.id, 'reviewer');
      expect(updated.currentRole).toBe('reviewer');
    });

    it('setCurrentRole clears to null', async () => {
      const ws = await service.create({ skillId, name: 'roled' });
      await service.setCurrentRole(ws.id, 'reviewer');
      const cleared = await service.setCurrentRole(ws.id, null);
      expect(cleared.currentRole).toBeNull();
    });
  });

  describe('artifacts', () => {
    it('createArtifact and listArtifacts', async () => {
      const ws = await service.create({ skillId, name: 'art-ws' });
      const artifact = await service.createArtifact({
        workspaceId: ws.id,
        skillId,
        type: 'spec',
        title: 'Design Spec',
        content: { body: 'content here' },
      });
      expect(artifact.id).toBeDefined();
      expect(artifact.status).toBe('draft');
      expect(artifact.title).toBe('Design Spec');

      const listed = await service.listArtifacts(ws.id);
      expect(listed).toHaveLength(1);
      expect(listed[0].id).toBe(artifact.id);
    });

    it('updateArtifact changes status and content', async () => {
      const ws = await service.create({ skillId, name: 'art-ws' });
      const artifact = await service.createArtifact({
        workspaceId: ws.id,
        skillId,
        type: 'doc',
        title: 'Doc',
        content: { v: 1 },
      });
      const updated = await service.updateArtifact(artifact.id, {
        status: 'pending_approval',
        content: { v: 2 },
      });
      expect(updated.status).toBe('pending_approval');
      expect(updated.content).toEqual({ v: 2 });
    });

    it('updateArtifact throws for nonexistent', async () => {
      await expect(service.updateArtifact(makeId(999), { title: 'x' })).rejects.toThrow('SkillWorkspaceArtifact not found');
    });
  });

  describe('workspace lockVersion', () => {
    it('create initializes lockVersion to 0', async () => {
      const ws = await service.create({ skillId, name: 'versioned' });
      expect(ws.lockVersion).toBe(0);
    });

    it('workspace persisted with lockVersion=1 after first save', async () => {
      const ws = await service.create({ skillId, name: 'versioned' });
      const loaded = await service.get(ws.id);
      // put increments lockVersion from 0 to 1
      expect(loaded!.lockVersion).toBe(1);
    });
  });

  describe('artifact versioning fields', () => {
    it('createArtifact sets default versioning fields', async () => {
      const ws = await service.create({ skillId, name: 'art-ws' });
      const artifact = await service.createArtifact({
        workspaceId: ws.id,
        skillId,
        type: 'report',
        title: 'Report',
        content: { body: 'test' },
      });
      expect(artifact.parentArtifactId).toBeNull();
      expect(artifact.version).toBe(1);
      expect(artifact.createdByRunId).toBeNull();
      expect(artifact.createdByRole).toBeNull();
    });

    it('createArtifact propagates provenance fields', async () => {
      const ws = await service.create({ skillId, name: 'art-ws' });
      const runId = makeId(50);
      const artifact = await service.createArtifact({
        workspaceId: ws.id,
        skillId,
        type: 'report',
        title: 'Report',
        content: { body: 'test' },
        createdByRunId: runId,
        createdByRole: 'analyst',
      });
      expect(artifact.createdByRunId).toBe(runId);
      expect(artifact.createdByRole).toBe('analyst');
    });

    it('createArtifact with parentArtifactId auto-increments version', async () => {
      const ws = await service.create({ skillId, name: 'art-ws' });
      const v1 = await service.createArtifact({
        workspaceId: ws.id,
        skillId,
        type: 'report',
        title: 'Report v1',
        content: { body: 'v1' },
      });
      expect(v1.version).toBe(1);

      const v2 = await service.createArtifact({
        workspaceId: ws.id,
        skillId,
        type: 'report',
        title: 'Report v2',
        content: { body: 'v2' },
        parentArtifactId: v1.id,
      });
      expect(v2.version).toBe(2);
      expect(v2.parentArtifactId).toBe(v1.id);
    });
  });

  describe('approval refs', () => {
    it('attachApprovalRef and listApprovalRefs', async () => {
      const ws = await service.create({ skillId, name: 'approval-ws' });
      const approvalId = makeId(50);
      const ref = await service.attachApprovalRef({
        workspaceId: ws.id,
        approvalId,
        kind: 'artifact_review',
      });
      expect(ref.id).toBeDefined();
      expect(ref.workspaceId).toBe(ws.id);
      expect(ref.approvalId).toBe(approvalId);
      expect(ref.kind).toBe('artifact_review');

      const listed = await service.listApprovalRefs(ws.id);
      expect(listed).toHaveLength(1);
      expect(listed[0].id).toBe(ref.id);
    });
  });
});
