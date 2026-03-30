import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryFilesystemHandleRepository } from '@/lib/db/repositories/in-memory/in-memory-filesystem-handle.repository';
import type { FilesystemHandleRecord, UUIDv7, IsoDateString } from '@/types';

function makeRecord(
  id: string,
  kind: 'file' | 'directory',
  name: string,
  grantedToSkillIds: string[],
): FilesystemHandleRecord {
  return {
    id: id as UUIDv7,
    kind,
    name,
    handle: { kind, name } as unknown as FileSystemFileHandle,
    grantedToSkillIds: grantedToSkillIds as UUIDv7[],
    createdAt: new Date().toISOString() as IsoDateString,
  };
}

describe('InMemoryFilesystemHandleRepository', () => {
  let repo: InMemoryFilesystemHandleRepository;

  beforeEach(() => {
    repo = new InMemoryFilesystemHandleRepository();
  });

  describe('CRUD operations', () => {
    it('puts and gets a record', async () => {
      const record = makeRecord('h1', 'file', 'test.txt', ['s1']);
      await repo.put(record);
      const result = await repo.get('h1' as UUIDv7);
      expect(result).toBeDefined();
      expect(result!.name).toBe('test.txt');
    });

    it('returns undefined for nonexistent id', async () => {
      const result = await repo.get('nonexistent' as UUIDv7);
      expect(result).toBeUndefined();
    });

    it('deletes a record', async () => {
      const record = makeRecord('h1', 'file', 'test.txt', ['s1']);
      await repo.put(record);
      await repo.delete('h1');
      const result = await repo.get('h1' as UUIDv7);
      expect(result).toBeUndefined();
    });

    it('counts records', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1']));
      await repo.put(makeRecord('h2', 'file', 'b.txt', ['s1']));
      expect(await repo.count()).toBe(2);
    });

    it('clears all records', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1']));
      await repo.clear();
      expect(await repo.count()).toBe(0);
    });
  });

  describe('getBySkillId', () => {
    it('returns records granted to the skill', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1']));
      await repo.put(makeRecord('h2', 'file', 'b.txt', ['s2']));
      await repo.put(makeRecord('h3', 'file', 'c.txt', ['s1', 's2']));

      const results = await repo.getBySkillId('s1' as UUIDv7);
      expect(results).toHaveLength(2);
      expect(results.map((r) => r.id).sort()).toEqual(['h1', 'h3']);
    });

    it('returns empty array when no handles for skill', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1']));
      const results = await repo.getBySkillId('s99' as UUIDv7);
      expect(results).toHaveLength(0);
    });
  });

  describe('grantToSkill', () => {
    it('adds skillId to grantedToSkillIds', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1']));
      await repo.grantToSkill('h1' as UUIDv7, 's2' as UUIDv7);
      const record = await repo.get('h1' as UUIDv7);
      expect(record!.grantedToSkillIds).toEqual(['s1', 's2']);
    });

    it('does not duplicate skillId', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1']));
      await repo.grantToSkill('h1' as UUIDv7, 's1' as UUIDv7);
      const record = await repo.get('h1' as UUIDv7);
      expect(record!.grantedToSkillIds).toEqual(['s1']);
    });

    it('no-ops for nonexistent handle', async () => {
      await expect(repo.grantToSkill('nonexistent' as UUIDv7, 's1' as UUIDv7)).resolves.toBeUndefined();
    });
  });

  describe('revokeFromSkill', () => {
    it('removes skillId from grantedToSkillIds', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1', 's2']));
      await repo.revokeFromSkill('h1' as UUIDv7, 's1' as UUIDv7);
      const record = await repo.get('h1' as UUIDv7);
      expect(record!.grantedToSkillIds).toEqual(['s2']);
    });

    it('no-ops for nonexistent handle', async () => {
      await expect(repo.revokeFromSkill('nonexistent' as UUIDv7, 's1' as UUIDv7)).resolves.toBeUndefined();
    });
  });

  describe('deleteBySkillId', () => {
    it('deletes records only granted to the skill', async () => {
      await repo.put(makeRecord('h1', 'file', 'a.txt', ['s1']));
      await repo.put(makeRecord('h2', 'file', 'b.txt', ['s1', 's2']));
      await repo.put(makeRecord('h3', 'file', 'c.txt', ['s2']));

      await repo.deleteBySkillId('s1' as UUIDv7);

      // h1 should be deleted (sole owner)
      expect(await repo.get('h1' as UUIDv7)).toBeUndefined();
      // h2 should remain but without s1
      const h2 = await repo.get('h2' as UUIDv7);
      expect(h2).toBeDefined();
      expect(h2!.grantedToSkillIds).toEqual(['s2']);
      // h3 should be untouched
      const h3 = await repo.get('h3' as UUIDv7);
      expect(h3!.grantedToSkillIds).toEqual(['s2']);
    });
  });
});
