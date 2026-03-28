import { describe, it, expect } from 'vitest';
import { SkillWorkspaceService } from '@/lib/skill-workspace/skill-workspace-service';
import type { UUIDv7, IsoDateString } from '@/types';
import type {
  SkillWorkspaceRepository,
  SkillWorkspaceArtifactRepository,
  SkillWorkspaceApprovalRefRepository,
} from '@/lib/db/repositories/interfaces';

const ts = '2025-01-01T00:00:00.000Z' as IsoDateString;
const skillId = '01942e8f-0000-7000-8000-000000000001' as UUIDv7;

function createInMemoryRepo<T extends { id: string }>() {
  const items = new Map<string, T>();
  return {
    get: async (id: string) => items.get(id),
    getAll: async () => [...items.values()],
    put: async (item: T) => { items.set(item.id, item); return item.id; },
    bulkPut: async (batch: T[]) => { batch.forEach(i => items.set(i.id, i)); return batch.map(i => i.id); },
    delete: async (id: string) => { items.delete(id); },
    count: async () => items.size,
    clear: async () => items.clear(),
  };
}

function createWorkspaceRepo(): SkillWorkspaceRepository {
  const base = createInMemoryRepo<any>();
  return {
    ...base,
    getBySkillId: async (sid: string) => [...(await base.getAll())].filter((w: any) => w.skillId === sid),
    getByStatus: async (status: string) => [...(await base.getAll())].filter((w: any) => w.status === status),
    getByName: async (name: string) => [...(await base.getAll())].filter((w: any) => w.name === name),
  } as unknown as SkillWorkspaceRepository;
}

function createArtifactRepo(): SkillWorkspaceArtifactRepository {
  const base = createInMemoryRepo<any>();
  return {
    ...base,
    getByWorkspaceId: async (wid: string) => [...(await base.getAll())].filter((a: any) => a.workspaceId === wid),
    getByStatus: async (status: string) => [...(await base.getAll())].filter((a: any) => a.status === status),
    getBySkillId: async (sid: string) => [...(await base.getAll())].filter((a: any) => a.skillId === sid),
  } as unknown as SkillWorkspaceArtifactRepository;
}

function createApprovalRefRepo(): SkillWorkspaceApprovalRefRepository {
  const base = createInMemoryRepo<any>();
  return {
    ...base,
    getByWorkspaceId: async (wid: string) => [...(await base.getAll())].filter((r: any) => r.workspaceId === wid),
    getByApprovalId: async (aid: string) => [...(await base.getAll())].filter((r: any) => r.approvalId === aid),
  } as unknown as SkillWorkspaceApprovalRefRepository;
}

describe('Workspace artifact isolation', () => {
  it('artifacts for workspace A do not appear in workspace B list', async () => {
    const service = new SkillWorkspaceService(
      createWorkspaceRepo(),
      createArtifactRepo(),
      createApprovalRefRepo(),
    );

    // Create two workspaces for the same skill
    const wsA = await service.create({ skillId, name: 'Workspace A' });
    const wsB = await service.create({ skillId, name: 'Workspace B' });

    // Create artifacts in each workspace
    const artifactA = await service.createArtifact({
      workspaceId: wsA.id,
      skillId,
      type: 'document',
      title: 'Artifact in A',
      content: { body: 'Content A' },
    });

    const artifactB = await service.createArtifact({
      workspaceId: wsB.id,
      skillId,
      type: 'report',
      title: 'Artifact in B',
      content: { body: 'Content B' },
    });

    // List artifacts for each workspace
    const artifactsA = await service.listArtifacts(wsA.id);
    const artifactsB = await service.listArtifacts(wsB.id);

    // Verify isolation
    expect(artifactsA).toHaveLength(1);
    expect(artifactsA[0].title).toBe('Artifact in A');
    expect(artifactsA[0].workspaceId).toBe(wsA.id);

    expect(artifactsB).toHaveLength(1);
    expect(artifactsB[0].title).toBe('Artifact in B');
    expect(artifactsB[0].workspaceId).toBe(wsB.id);
  });

  it('multiple artifacts in same workspace are all returned', async () => {
    const service = new SkillWorkspaceService(
      createWorkspaceRepo(),
      createArtifactRepo(),
      createApprovalRefRepo(),
    );

    const ws = await service.create({ skillId, name: 'Multi-Artifact WS' });

    await service.createArtifact({
      workspaceId: ws.id,
      skillId,
      type: 'document',
      title: 'First',
      content: {},
    });
    await service.createArtifact({
      workspaceId: ws.id,
      skillId,
      type: 'report',
      title: 'Second',
      content: {},
    });

    const artifacts = await service.listArtifacts(ws.id);
    expect(artifacts).toHaveLength(2);
  });

  it('createArtifact rejects mismatched skillId', async () => {
    const service = new SkillWorkspaceService(
      createWorkspaceRepo(),
      createArtifactRepo(),
      createApprovalRefRepo(),
    );

    const ws = await service.create({ skillId, name: 'Owned by skill A' });
    const otherSkillId = '01942e8f-0000-7000-8000-000000000002' as UUIDv7;

    await expect(
      service.createArtifact({
        workspaceId: ws.id,
        skillId: otherSkillId,
        type: 'document',
        title: 'Cross-skill artifact',
        content: {},
      }),
    ).rejects.toThrow('skillId mismatch');
  });

  it('createArtifact rejects non-existent workspace', async () => {
    const service = new SkillWorkspaceService(
      createWorkspaceRepo(),
      createArtifactRepo(),
      createApprovalRefRepo(),
    );

    const fakeId = '01942e8f-0000-7000-8000-ffffffffffff' as UUIDv7;

    await expect(
      service.createArtifact({
        workspaceId: fakeId,
        skillId,
        type: 'document',
        title: 'Orphan artifact',
        content: {},
      }),
    ).rejects.toThrow('not found');
  });

  it('approval refs are isolated per workspace', async () => {
    const service = new SkillWorkspaceService(
      createWorkspaceRepo(),
      createArtifactRepo(),
      createApprovalRefRepo(),
    );

    const wsA = await service.create({ skillId, name: 'WS A' });
    const wsB = await service.create({ skillId, name: 'WS B' });

    await service.attachApprovalRef({
      workspaceId: wsA.id,
      approvalId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
      kind: 'artifact_review',
    });

    const refsA = await service.listApprovalRefs(wsA.id);
    const refsB = await service.listApprovalRefs(wsB.id);

    expect(refsA).toHaveLength(1);
    expect(refsB).toHaveLength(0);
  });
});
