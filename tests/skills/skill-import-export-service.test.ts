import { describe, it, expect, beforeEach } from 'vitest';
import {
  exportSkill,
  importSkill,
  serializeExportPackage,
  deserializeExportPackage,
  validateExportPackageStructure,
} from '@/lib/skills/skill-import-export-service';
import type { SkillImportExportDeps } from '@/lib/skills/skill-import-export-service';
import type { SkillPackage, UUIDv7, IsoDateString, SkillExportPackage } from '@/types';
import type { SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import { makeSkillPackage, makeSkillDraft, makeSkillId, makeSkillManifest, resetSkillIdCounter, skillTs } from './skill-test-helpers';

function createInMemoryRepo<T extends { id: string }>() {
  const store = new Map<string, T>();
  return {
    async get(id: string) { return store.get(id); },
    async getAll() { return [...store.values()]; },
    async put(entity: T) { store.set(entity.id, entity); return entity.id; },
    async bulkPut(entities: T[]) { entities.forEach((e) => store.set(e.id, e)); return entities.map((e) => e.id); },
    async delete(id: string) { store.delete(id); },
    async count() { return store.size; },
    async clear() { store.clear(); },
  };
}

function createPackageRepo(): SkillPackageRepository {
  return {
    ...createInMemoryRepo<SkillPackage>(),
    async getByLifecycleState() { return []; },
    async getBySourceType() { return []; },
    async getByAuthorshipOrigin() { return []; },
  };
}

describe('SkillImportExportService', () => {
  let deps: SkillImportExportDeps;
  let packageRepo: SkillPackageRepository;

  beforeEach(() => {
    resetSkillIdCounter();
    packageRepo = createPackageRepo();
    deps = {
      packageRepo,
      idGen: () => makeSkillId(),
      tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    };
  });

  describe('exportSkill', () => {
    it('exports a local skill as SkillExportPackage', async () => {
      const pkg = makeSkillPackage({ sourceType: 'local' });
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      expect(exported.formatVersion).toBe('2.0');
      expect(exported.name).toBe(pkg.name);
      expect(exported.moduleSource).toBe(pkg.moduleSource);
    });

    it('strips config from export', async () => {
      const pkg = makeSkillPackage({ config: { key: 'value' } });
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      expect((exported as unknown as Record<string, unknown>).config).toBeUndefined();
    });

    it('strips trustMetadata from export', async () => {
      const pkg = makeSkillPackage({
        trustMetadata: { verified: true, repositoryStars: 100, lastCommitAt: null, isOfficial: false, lastAuditedAt: null, securityStatus: 'audited' },
      });
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      expect((exported as unknown as Record<string, unknown>).trustMetadata).toBeUndefined();
    });

    it('rejects export of private skills', async () => {
      const pkg = makeSkillPackage({ sourceType: 'private' });
      await packageRepo.put(pkg);
      await expect(exportSkill(deps, pkg.id)).rejects.toThrow(/private/i);
    });

    it('includes checksum in distributionMeta', async () => {
      const pkg = makeSkillPackage();
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      expect(exported.distributionMeta.checksum).toBeDefined();
      expect(exported.distributionMeta.checksum.length).toBeGreaterThan(0);
    });

    it('throws when skill not found', async () => {
      await expect(exportSkill(deps, 'nonexistent' as UUIDv7)).rejects.toThrow(/not found/i);
    });
  });

  describe('importSkill', () => {
    it('creates a new draft from export package', async () => {
      const pkg = makeSkillPackage();
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      const draft = await importSkill(deps, exported);
      expect(draft.name).toBe(exported.name);
      expect(draft.moduleSource).toBe(exported.moduleSource);
    });

    it('assigns new ID', async () => {
      const pkg = makeSkillPackage();
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      const draft = await importSkill(deps, exported);
      expect(draft.id).not.toBe(pkg.id);
    });

    it('sets sourceType to local', async () => {
      const pkg = makeSkillPackage({ sourceType: 'marketplace' });
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      const draft = await importSkill(deps, exported);
      expect(draft.sourceType).toBe('local');
    });

    it('sets authorship to user', async () => {
      const pkg = makeSkillPackage({ authorship: { origin: 'agent' } });
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      const draft = await importSkill(deps, exported);
      expect(draft.authorship.origin).toBe('user');
    });

    it('persists to draft repository', async () => {
      const pkg = makeSkillPackage();
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      const draft = await importSkill(deps, exported);
      const stored = await packageRepo.get(draft.id);
      expect(stored).toBeDefined();
    });

    it('rejects invalid formatVersion', async () => {
      const badPkg = { formatVersion: '99.0' } as unknown as SkillExportPackage;
      await expect(importSkill(deps, badPkg)).rejects.toThrow(/format/i);
    });
  });

  describe('serialization roundtrip', () => {
    it('serialize then deserialize produces equivalent package', async () => {
      const pkg = makeSkillPackage();
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      const json = serializeExportPackage(exported);
      const deserialized = deserializeExportPackage(json);
      expect(deserialized.name).toBe(exported.name);
      expect(deserialized.formatVersion).toBe('2.0');
    });

    it('deserialize rejects invalid JSON', () => {
      expect(() => deserializeExportPackage('not json')).toThrow();
    });

    it('deserialize rejects missing formatVersion', () => {
      expect(() => deserializeExportPackage(JSON.stringify({ name: 'test' }))).toThrow(/not a valid skill export package/i);
    });

    it('deserialize rejects package with missing required fields', () => {
      const incomplete = JSON.stringify({ formatVersion: '2.0' });
      expect(() => deserializeExportPackage(incomplete)).toThrow(/incomplete skill package/i);
    });

    it('deserialize shows structured error for invalid JSON', () => {
      expect(() => deserializeExportPackage('{{bad')).toThrow(/invalid json syntax/i);
    });
  });

  describe('validateExportPackageStructure', () => {
    it('returns empty array for valid package', async () => {
      const pkg = makeSkillPackage();
      await packageRepo.put(pkg);
      const exported = await exportSkill(deps, pkg.id);
      expect(validateExportPackageStructure(exported)).toEqual([]);
    });

    it('returns errors for missing top-level fields', () => {
      const errors = validateExportPackageStructure({ formatVersion: '2.0' });
      expect(errors).toContain("missing required field 'name'");
      expect(errors).toContain("missing required field 'description'");
      expect(errors).toContain("missing required field 'manifest'");
      expect(errors).toContain("missing required field 'moduleSource'");
    });

    it('returns error for empty name', () => {
      const errors = validateExportPackageStructure({ formatVersion: '2.0', name: '  ' });
      expect(errors).toContain("'name' must not be empty");
    });

    it('returns errors for missing manifest fields', () => {
      const errors = validateExportPackageStructure({
        formatVersion: '2.0',
        name: 'test',
        description: 'test',
        version: '1.0.0',
        author: 'me',
        manifest: {},
        moduleSource: 'code',
        distributionMeta: {},
      });
      expect(errors).toContain("missing manifest field 'schemaVersion'");
      expect(errors).toContain("missing manifest field 'capabilities'");
      expect(errors).toContain("missing manifest field 'sandbox'");
    });

    it('returns error for non-object input', () => {
      const errors = validateExportPackageStructure('string');
      expect(errors).toContain('Package must be a JSON object');
    });

    it('returns error for null input', () => {
      const errors = validateExportPackageStructure(null);
      expect(errors).toContain('Package must be a JSON object');
    });
  });
});
