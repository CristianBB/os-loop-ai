import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeId, ts } from '../../db-test-helpers';
import { makeDef } from './entity-factories';
import type { SkillDefinitionRepository } from '@/lib/db/repositories/interfaces';

export function skillDefinitionRepositoryContract(
  setup: () => { repo: SkillDefinitionRepository; cleanup: () => Promise<void> },
): void {
  describe('SkillDefinitionRepository contract', () => {
    let repo: SkillDefinitionRepository;
    let cleanup: () => Promise<void>;

    beforeEach(() => {
      ({ repo, cleanup } = setup());
    });

    afterEach(async () => {
      await cleanup();
    });

    it('put and get round-trips correctly', async () => {
      const def = makeDef({ id: makeId(1), slug: 'summarizer' });
      await repo.put(def);
      const result = await repo.get(def.id);
      expect(result).toBeDefined();
      expect(result!.slug).toBe('summarizer');
    });

    it('put with same id overwrites (idempotent upsert)', async () => {
      const def = makeDef({ id: makeId(1), slug: 'original' });
      await repo.put(def);
      await repo.put({ ...def, displayName: 'Updated' });
      const result = await repo.get(def.id);
      expect(result!.displayName).toBe('Updated');
    });

    it('getBySlug returns the matching definition', async () => {
      const def = makeDef({ id: makeId(1), slug: 'email-mgr' });
      await repo.put(def);
      const result = await repo.getBySlug('default', 'email-mgr');
      expect(result).toBeDefined();
      expect(result!.id).toBe(def.id);
    });

    it('getBySlug returns undefined for unknown slug', async () => {
      const result = await repo.getBySlug('default', 'nonexistent');
      expect(result).toBeUndefined();
    });

    it('getBySlug scopes lookup to workspaceId', async () => {
      await repo.put(makeDef({ id: makeId(1), slug: 'my-skill', workspaceId: 'ws-a' }));
      const result = await repo.getBySlug('ws-b', 'my-skill');
      expect(result).toBeUndefined();
    });

    it('existsBySlug returns true when slug exists in workspace', async () => {
      await repo.put(makeDef({ id: makeId(1), slug: 'my-skill' }));
      expect(await repo.existsBySlug('default', 'my-skill')).toBe(true);
    });

    it('existsBySlug returns false when slug is absent', async () => {
      expect(await repo.existsBySlug('default', 'ghost')).toBe(false);
    });

    it('existsBySlug scopes check to workspaceId', async () => {
      await repo.put(makeDef({ id: makeId(1), slug: 'my-skill', workspaceId: 'ws-a' }));
      expect(await repo.existsBySlug('ws-b', 'my-skill')).toBe(false);
    });

    it('listByWorkspace returns only definitions for that workspace', async () => {
      await repo.bulkPut([
        makeDef({ id: makeId(1), slug: 'skill-a', workspaceId: 'ws-1' }),
        makeDef({ id: makeId(2), slug: 'skill-b', workspaceId: 'ws-1' }),
        makeDef({ id: makeId(3), slug: 'skill-c', workspaceId: 'ws-2' }),
      ]);
      const results = await repo.listByWorkspace('ws-1');
      expect(results).toHaveLength(2);
      expect(results.every((d) => d.workspaceId === 'ws-1')).toBe(true);
    });

    it('listByWorkspace returns empty array for unknown workspace', async () => {
      const results = await repo.listByWorkspace('empty-ws');
      expect(results).toHaveLength(0);
    });

    it('listByWorkspace includes archived definitions (raw repo does not filter)', async () => {
      await repo.bulkPut([
        makeDef({ id: makeId(1), slug: 'active', lifecycleStatus: 'ready' }),
        makeDef({ id: makeId(2), slug: 'archived', lifecycleStatus: 'archived', archivedAt: ts }),
      ]);
      const results = await repo.listByWorkspace('default');
      expect(results).toHaveLength(2);
    });

    it('archive sets lifecycleStatus to archived and stamps archivedAt and updatedAt', async () => {
      const def = makeDef({ id: makeId(1), slug: 'to-archive', lifecycleStatus: 'ready' });
      await repo.put(def);
      const archivedAt = '2025-06-01T00:00:00.000Z' as typeof ts;
      await repo.archive('default', def.id, archivedAt);
      const result = await repo.get(def.id);
      expect(result!.lifecycleStatus).toBe('archived');
      expect(result!.archivedAt).toBe(archivedAt);
      expect(result!.updatedAt).toBe(archivedAt);
    });

    it('archive is a no-op when workspaceId does not match', async () => {
      const def = makeDef({ id: makeId(1), slug: 'skill', workspaceId: 'ws-a' });
      await repo.put(def);
      await repo.archive('ws-b', def.id, '2025-06-01T00:00:00.000Z' as typeof ts);
      const result = await repo.get(def.id);
      expect(result!.lifecycleStatus).toBe('ready');
    });
  });
}
