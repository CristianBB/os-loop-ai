import { describe, it, expect, beforeEach } from 'vitest';
import { activateSkill, disableSkill, enableSkill } from '@/lib/skills/skill-lifecycle-service';
import type { SkillLifecycleDeps } from '@/lib/skills/skill-lifecycle-service';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { buildFromLegacyPackage } from './skill-test-helpers';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillPackage, UUIDv7, IsoDateString } from '@/types';
import type { SkillPackageRepository } from '@/lib/db/repositories/interfaces';
import { makeSkillDraft, makeSkillPackage, makeSkillId, makeSkillManifest, resetSkillIdCounter } from './skill-test-helpers';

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
  const base = createInMemoryRepo<SkillPackage>();
  return {
    ...base,
    async getByLifecycleState() { return []; },
    async getBySourceType() { return []; },
    async getByAuthorshipOrigin() { return []; },
  };
}

describe('SkillLifecycleService', () => {
  let deps: SkillLifecycleDeps;
  let packageRepo: SkillPackageRepository;

  beforeEach(() => {
    resetSkillIdCounter();
    packageRepo = createPackageRepo();
    deps = {
      packageRepo,
      skillRegistry: createSkillRegistry(),
      toolRegistry: createToolRegistry(),
      idGen: () => makeSkillId(),
      tsGen: () => '2025-06-01T12:00:00.000Z' as IsoDateString,
    };
  });

  describe('activateSkill', () => {
    it('validates draft before activation', async () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest() });
      await packageRepo.put(draft);
      const pkg = await activateSkill(deps, draft.id);
      expect(pkg.lifecycleState).toBe('ready');
    });

    it('throws when validation fails', async () => {
      const draft = makeSkillDraft({
        name: '',
        manifest: { capabilities: [] },
      });
      await packageRepo.put(draft);
      await expect(activateSkill(deps, draft.id)).rejects.toThrow(/validation/i);
    });

    it('creates SkillPackage from valid draft', async () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest() });
      await packageRepo.put(draft);
      const pkg = await activateSkill(deps, draft.id);
      expect(pkg.name).toBe(draft.name);
      expect(pkg.version).toBe(draft.version);
      expect(pkg.moduleSource).toEqual(draft.moduleSource);
    });

    it('sets lifecycleState to ready', async () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest() });
      await packageRepo.put(draft);
      const pkg = await activateSkill(deps, draft.id);
      expect(pkg.lifecycleState).toBe('ready');
    });

    it('persists package to repository', async () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest() });
      await packageRepo.put(draft);
      const pkg = await activateSkill(deps, draft.id);
      const stored = await packageRepo.get(pkg.id);
      expect(stored).toBeDefined();
    });

    it('does not register package in SkillRegistry (registration removed)', async () => {
      const draft = makeSkillDraft({ manifest: makeSkillManifest() });
      await packageRepo.put(draft);
      const pkg = await activateSkill(deps, draft.id);
      const resolved = deps.skillRegistry.resolve(pkg.id);
      expect(resolved).toBeUndefined();
    });

    it('throws when draft not found', async () => {
      await expect(activateSkill(deps, 'nonexistent' as UUIDv7)).rejects.toThrow(/not found/i);
    });
  });

  describe('disableSkill', () => {
    it('sets lifecycleState to disabled', async () => {
      const pkg = makeSkillPackage({ lifecycleState: 'installed' });
      await packageRepo.put(pkg);
      const { definition, version, instance } = buildFromLegacyPackage(pkg);
      deps.skillRegistry.register(definition, version, instance);
      const disabled = await disableSkill(deps, pkg.id);
      expect(disabled.lifecycleState).toBe('disabled');
    });

    it('persists updated package', async () => {
      const pkg = makeSkillPackage({ lifecycleState: 'installed' });
      await packageRepo.put(pkg);
      const { definition, version, instance } = buildFromLegacyPackage(pkg);
      deps.skillRegistry.register(definition, version, instance);
      await disableSkill(deps, pkg.id);
      const stored = await packageRepo.get(pkg.id);
      expect(stored!.lifecycleState).toBe('disabled');
    });

    it('unregisters from SkillRegistry', async () => {
      const pkg = makeSkillPackage({ lifecycleState: 'installed' });
      await packageRepo.put(pkg);
      const { definition, version, instance } = buildFromLegacyPackage(pkg);
      deps.skillRegistry.register(definition, version, instance);
      await disableSkill(deps, pkg.id);
      expect(deps.skillRegistry.resolve(pkg.id)).toBeUndefined();
    });

    it('throws when package not found', async () => {
      await expect(disableSkill(deps, 'nonexistent' as UUIDv7)).rejects.toThrow(/not found/i);
    });
  });

  describe('enableSkill', () => {
    it('sets lifecycleState to installed (no longer registers)', async () => {
      const pkg = makeSkillPackage({ lifecycleState: 'disabled' });
      await packageRepo.put(pkg);
      const enabled = await enableSkill(deps, pkg.id);
      expect(enabled.lifecycleState).toBe('installed');
    });
  });
});
