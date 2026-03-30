import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillWorkspaceArtifactRepository } from '@/lib/db/repositories/skill-workspace-artifact.repository';
import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';
import type { IsoDateString, UUIDv7 } from '@/types';

const workspaceId = makeId(1);
const skillId = makeId(2);
const runId = makeId(3);

function makeArtifact(overrides: Partial<SkillWorkspaceArtifact> & { id: UUIDv7 }): SkillWorkspaceArtifact {
  return {
    workspaceId,
    skillId,
    type: 'report',
    title: 'Test Report',
    status: 'draft',
    content: { body: 'test' },
    parentArtifactId: null,
    version: 1,
    createdByRunId: null,
    createdByRole: null,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('Artifact Versioning & Provenance', () => {
  let db: AppDatabase;
  let repo: DexieSkillWorkspaceArtifactRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillWorkspaceArtifactRepository(db.skillWorkspaceArtifacts);
  });

  afterEach(async () => {
    await db.delete();
  });

  it('round-trips artifact with provenance fields', async () => {
    const artifact = makeArtifact({
      id: makeId(10),
      createdByRunId: runId,
      createdByRole: 'analyst',
      version: 3,
      parentArtifactId: makeId(9),
    });

    await repo.put(artifact);
    const loaded = await repo.get(artifact.id);

    expect(loaded).toBeDefined();
    expect(loaded!.parentArtifactId).toBe(makeId(9));
    expect(loaded!.version).toBe(3);
    expect(loaded!.createdByRunId).toBe(runId);
    expect(loaded!.createdByRole).toBe('analyst');
  });

  describe('getVersionChain', () => {
    it('returns single-item chain for artifact with no parent', async () => {
      const a = makeArtifact({ id: makeId(10) });
      await repo.put(a);

      const chain = await repo.getVersionChain(a.id);
      expect(chain).toHaveLength(1);
      expect(chain[0].id).toBe(a.id);
    });

    it('returns ordered 3-deep chain (oldest first)', async () => {
      const v1 = makeArtifact({ id: makeId(10), version: 1, parentArtifactId: null });
      const v2 = makeArtifact({ id: makeId(11), version: 2, parentArtifactId: makeId(10) });
      const v3 = makeArtifact({ id: makeId(12), version: 3, parentArtifactId: makeId(11) });

      await repo.bulkPut([v1, v2, v3]);

      const chain = await repo.getVersionChain(makeId(12));
      expect(chain).toHaveLength(3);
      expect(chain[0].id).toBe(makeId(10));
      expect(chain[1].id).toBe(makeId(11));
      expect(chain[2].id).toBe(makeId(12));
    });
  });

  describe('getLatestVersion', () => {
    it('returns highest-version non-superseded artifact', async () => {
      const v1 = makeArtifact({ id: makeId(10), version: 1, status: 'superseded' });
      const v2 = makeArtifact({ id: makeId(11), version: 2, status: 'approved' });
      const v3 = makeArtifact({ id: makeId(12), version: 3, status: 'draft' });

      await repo.bulkPut([v1, v2, v3]);

      const latest = await repo.getLatestVersion(workspaceId, 'report');
      expect(latest).toBeDefined();
      expect(latest!.id).toBe(makeId(12));
      expect(latest!.version).toBe(3);
    });

    it('returns undefined when no artifacts of the type exist', async () => {
      const latest = await repo.getLatestVersion(workspaceId, 'nonexistent');
      expect(latest).toBeUndefined();
    });

    it('skips superseded artifacts', async () => {
      const v1 = makeArtifact({ id: makeId(10), version: 1, status: 'superseded' });
      const v2 = makeArtifact({ id: makeId(11), version: 2, status: 'superseded' });
      await repo.bulkPut([v1, v2]);

      const latest = await repo.getLatestVersion(workspaceId, 'report');
      expect(latest).toBeUndefined();
    });
  });

  describe('supersede', () => {
    it('marks old as superseded and creates new with correct parentArtifactId and version', async () => {
      const original = makeArtifact({ id: makeId(10), version: 1, status: 'approved' });
      await repo.put(original);

      const newArtifact = makeArtifact({
        id: makeId(11),
        title: 'Updated Report',
        status: 'draft',
        createdByRunId: runId,
        createdByRole: 'editor',
      });

      const created = await repo.supersede(makeId(10), newArtifact);

      expect(created.parentArtifactId).toBe(makeId(10));
      expect(created.version).toBe(2);
      expect(created.createdByRunId).toBe(runId);
      expect(created.createdByRole).toBe('editor');

      const oldLoaded = await repo.get(makeId(10));
      expect(oldLoaded!.status).toBe('superseded');
    });

    it('rejects superseding an already-superseded artifact', async () => {
      const original = makeArtifact({ id: makeId(10), version: 1, status: 'superseded' });
      await repo.put(original);

      const newArtifact = makeArtifact({ id: makeId(11) });

      await expect(repo.supersede(makeId(10), newArtifact)).rejects.toThrow(
        'already superseded',
      );
    });

    it('rejects superseding a non-existent artifact', async () => {
      const newArtifact = makeArtifact({ id: makeId(11) });

      await expect(repo.supersede(makeId(99), newArtifact)).rejects.toThrow(
        'not found',
      );
    });
  });
});
