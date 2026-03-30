import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillDefinitionRepository } from '@/lib/db/repositories/skill-definition.repository';
import type { SkillDefinition } from '@/types/skill-definition';

function makeDef(overrides: Partial<SkillDefinition> & { id: ReturnType<typeof makeId>; slug: string }): SkillDefinition {
  return {
    workspaceId: 'default',
    displayName: overrides.slug,
    description: 'Test skill',
    sourceType: 'local',
    lifecycleStatus: 'ready',
    latestVersionId: null,
    defaultInstanceId: null,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('DexieSkillDefinitionRepository', () => {
  let db: AppDatabase;
  let repo: DexieSkillDefinitionRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillDefinitionRepository(db.skillDefinitions);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets a definition', async () => {
    const def = makeDef({ id: makeId(1), slug: 'summarizer' });
    await repo.put(def);
    const result = await repo.get(def.id);
    expect(result).toBeDefined();
    expect(result!.slug).toBe('summarizer');
  });

  it('getBySlug returns matching definition', async () => {
    const def = makeDef({ id: makeId(1), slug: 'email-mgr' });
    await repo.put(def);
    const result = await repo.getBySlug('default', 'email-mgr');
    expect(result).toBeDefined();
    expect(result!.id).toBe(def.id);
  });

  it('getBySlug returns undefined for non-existent slug', async () => {
    const result = await repo.getBySlug('default', 'nonexistent');
    expect(result).toBeUndefined();
  });

  it('getBySourceType filters correctly', async () => {
    await repo.bulkPut([
      makeDef({ id: makeId(1), slug: 'local-skill', sourceType: 'local' }),
      makeDef({ id: makeId(2), slug: 'mp-skill', sourceType: 'marketplace' }),
    ]);
    const results = await repo.getBySourceType('local');
    expect(results).toHaveLength(1);
    expect(results[0].slug).toBe('local-skill');
  });

  it('getByLifecycleStatus filters correctly', async () => {
    await repo.bulkPut([
      makeDef({ id: makeId(1), slug: 'ready-skill', lifecycleStatus: 'ready' }),
      makeDef({ id: makeId(2), slug: 'draft-skill', lifecycleStatus: 'draft' }),
      makeDef({ id: makeId(3), slug: 'archived-skill', lifecycleStatus: 'archived' }),
    ]);
    const results = await repo.getByLifecycleStatus('ready');
    expect(results).toHaveLength(1);
    expect(results[0].slug).toBe('ready-skill');
  });

  it('existsBySlug returns true when slug exists', async () => {
    await repo.put(makeDef({ id: makeId(1), slug: 'my-skill' }));
    const result = await repo.existsBySlug('default', 'my-skill');
    expect(result).toBe(true);
  });

  it('existsBySlug returns false when slug does not exist', async () => {
    const result = await repo.existsBySlug('default', 'nonexistent');
    expect(result).toBe(false);
  });

  it('existsBySlug scopes check to workspaceId', async () => {
    await repo.put(makeDef({ id: makeId(1), slug: 'my-skill', workspaceId: 'workspace-a' }));
    const result = await repo.existsBySlug('workspace-b', 'my-skill');
    expect(result).toBe(false);
  });

  it('archive sets lifecycleStatus to archived and sets archivedAt', async () => {
    const def = makeDef({ id: makeId(1), slug: 'to-archive', lifecycleStatus: 'ready' });
    await repo.put(def);
    const archivedAt = '2025-06-01T00:00:00.000Z';
    await repo.archive('default', def.id, archivedAt as Parameters<typeof repo.archive>[2]);
    const result = await repo.get(def.id);
    expect(result).toBeDefined();
    expect(result!.lifecycleStatus).toBe('archived');
    expect(result!.archivedAt).toBe(archivedAt);
    expect(result!.updatedAt).toBe(archivedAt);
  });

  it('archive does nothing when id belongs to a different workspace', async () => {
    const def = makeDef({ id: makeId(1), slug: 'other-ws-skill', workspaceId: 'workspace-a' });
    await repo.put(def);
    await repo.archive('workspace-b', def.id, '2025-06-01T00:00:00.000Z' as Parameters<typeof repo.archive>[2]);
    const result = await repo.get(def.id);
    expect(result!.lifecycleStatus).toBe('ready');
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

  it('listByWorkspace returns empty array when workspace has no definitions', async () => {
    const results = await repo.listByWorkspace('empty-workspace');
    expect(results).toHaveLength(0);
  });
});
