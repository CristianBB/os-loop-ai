import { describe, it, expect, beforeEach } from 'vitest';
import {
  createDraft,
  updateDraft,
  versionDraft,
  markAuthorship,
  deleteDraft,
} from '@/lib/skills/skill-authoring-service';
import type { SkillAuthoringDeps } from '@/lib/skills/skill-authoring-service';
import type { SkillPackage, UUIDv7, IsoDateString } from '@/types';
import type { SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import { makeCreateDraftInput, makeSkillDraft, resetSkillIdCounter, makeSkillId, skillTs } from './skill-test-helpers';

function createInMemoryDraftRepo(): SkillPackageRepository {
  const store = new Map<string, SkillPackage>();
  return {
    async get(id: string) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(entity: SkillPackage) { store.set(entity.id, entity); return entity.id; },
    async bulkPut(entities: SkillPackage[]) { entities.forEach((e) => store.set(e.id, e)); return entities.map((e) => e.id); },
    async delete(id: string) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
    async getByLifecycleState() { return []; },
    async getBySourceType() { return []; },
    async getByAuthorshipOrigin() { return []; },
  };
}

describe('SkillAuthoringService', () => {
  let deps: SkillAuthoringDeps;
  let repo: SkillPackageRepository;
  let callCount: number;

  beforeEach(() => {
    resetSkillIdCounter();
    callCount = 0;
    repo = createInMemoryDraftRepo();
    deps = {
      packageRepo: repo,
      idGen: () => makeSkillId(),
      tsGen: () => {
        callCount++;
        return `2025-06-0${callCount}T12:00:00.000Z` as IsoDateString;
      },
    };
  });

  describe('createDraft', () => {
    it('creates a draft with generated id and timestamps', async () => {
      const input = makeCreateDraftInput();
      const draft = await createDraft(deps, input);
      expect(draft.id).toBeDefined();
      expect(draft.createdAt).toBeDefined();
      expect(draft.updatedAt).toBeDefined();
    });

    it('sets version to 0.1.0', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      expect(draft.version).toBe('0.1.0');
    });

    it('sets sourceType to local for user-created', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput({ authorship: { origin: 'user' } }));
      expect(draft.sourceType).toBe('local');
    });

    it('sets sourceType to generated for agent-created', async () => {
      const runId = makeSkillId();
      const draft = await createDraft(deps, makeCreateDraftInput({
        authorship: { origin: 'agent', agentRunId: runId },
      }));
      expect(draft.sourceType).toBe('generated');
    });

    it('persists draft to repository', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const stored = await repo.get(draft.id);
      expect(stored).toBeDefined();
      expect(stored!.name).toBe(draft.name);
    });

    it('sets authorship correctly for user origin', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput({ authorship: { origin: 'user' } }));
      expect(draft.authorship.origin).toBe('user');
      expect(draft.authorship.agentRunId).toBeUndefined();
    });

    it('sets authorship correctly for agent origin with runId', async () => {
      const runId = makeSkillId();
      const draft = await createDraft(deps, makeCreateDraftInput({
        authorship: { origin: 'agent', agentRunId: runId },
      }));
      expect(draft.authorship.origin).toBe('agent');
      expect(draft.authorship.agentRunId).toBe(runId);
    });
  });

  describe('updateDraft', () => {
    it('updates name and description', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const updated = await updateDraft(deps, draft.id, { name: 'renamed', description: 'new desc' });
      expect(updated.name).toBe('renamed');
      expect(updated.description).toBe('new desc');
    });

    it('updates moduleSource', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const newModuleSource = 'export async function execute(args, host) { return "updated"; }';
      const updated = await updateDraft(deps, draft.id, { moduleSource: newModuleSource });
      expect(updated.moduleSource).toContain('updated');
    });

    it('bumps updatedAt', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const originalUpdatedAt = draft.updatedAt;
      const updated = await updateDraft(deps, draft.id, { name: 'changed' });
      expect(updated.updatedAt).not.toBe(originalUpdatedAt);
    });

    it('throws when draft not found', async () => {
      await expect(
        updateDraft(deps, 'nonexistent' as UUIDv7, { name: 'x' }),
      ).rejects.toThrow(/not found/i);
    });

    it('does not modify unspecified fields', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const updated = await updateDraft(deps, draft.id, { name: 'changed' });
      expect(updated.description).toBe(draft.description);
      expect(updated.moduleSource).toEqual(draft.moduleSource);
    });
  });

  describe('versionDraft', () => {
    it('updates version with valid semver', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const updated = await versionDraft(deps, draft.id, '1.0.0');
      expect(updated.version).toBe('1.0.0');
    });

    it('throws on invalid semver', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      await expect(versionDraft(deps, draft.id, 'bad')).rejects.toThrow(/semver/i);
    });

    it('throws when draft not found', async () => {
      await expect(
        versionDraft(deps, 'nonexistent' as UUIDv7, '1.0.0'),
      ).rejects.toThrow(/not found/i);
    });
  });

  describe('markAuthorship', () => {
    it('updates authorship to agent with runId', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const runId = makeSkillId();
      const updated = await markAuthorship(deps, draft.id, { origin: 'agent', agentRunId: runId });
      expect(updated.authorship.origin).toBe('agent');
      expect(updated.authorship.agentRunId).toBe(runId);
    });

    it('updates authorship to user', async () => {
      const runId = makeSkillId();
      const draft = await createDraft(deps, makeCreateDraftInput({
        authorship: { origin: 'agent', agentRunId: runId },
      }));
      const updated = await markAuthorship(deps, draft.id, { origin: 'user' });
      expect(updated.authorship.origin).toBe('user');
    });

    it('bumps updatedAt', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      const updated = await markAuthorship(deps, draft.id, { origin: 'user' });
      expect(updated.updatedAt).not.toBe(draft.updatedAt);
    });
  });

  describe('deleteDraft', () => {
    it('deletes existing draft', async () => {
      const draft = await createDraft(deps, makeCreateDraftInput());
      await deleteDraft(deps, draft.id);
      const result = await repo.get(draft.id);
      expect(result).toBeUndefined();
    });
  });
});
