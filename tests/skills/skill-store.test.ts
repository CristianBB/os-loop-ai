import { describe, it, expect, beforeEach } from 'vitest';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import {
  createTestSkillStoreDeps,
  makeSkillDraft,
  makeSkillPackage,
  makeSkillManifest,
  makeSkillExportPackage,
} from './skill-store-test-helpers';
import { serializeExportPackage } from '@/lib/skills/skill-import-export-service';

let deps: SkillStoreDeps;
let store: StoreApi<SkillStoreState>;

beforeEach(() => {
  deps = createTestSkillStoreDeps();
  store = createSkillStore(deps);
});

describe('skill-store', () => {
  describe('loadDrafts', () => {
    it('populates drafts from repository', async () => {
      const draft = makeSkillDraft();
      await deps.draftRepo.put(draft);

      await store.getState().loadDrafts();

      expect(store.getState().drafts).toHaveLength(1);
      expect(store.getState().drafts[0].id).toBe(draft.id);
    });
  });

  describe('loadPackages', () => {
    it('populates packages from repository', async () => {
      const pkg = makeSkillPackage();
      await deps.packageRepo.put(pkg);

      await store.getState().loadPackages();

      expect(store.getState().packages).toHaveLength(1);
      expect(store.getState().packages[0].id).toBe(pkg.id);
    });
  });

  describe('createDraft', () => {
    it('adds draft and refreshes list', async () => {
      const draft = await store.getState().createDraft({
        name: 'new-skill',
        description: 'A new skill',
        moduleSource: 'export async function execute(args, host) { return "done"; }',
        authorship: { origin: 'user' },
        author: 'test-user',
      });

      expect(draft.name).toBe('new-skill');
      expect(store.getState().drafts).toHaveLength(1);
      expect(store.getState().activeDraftId).toBe(draft.id);
    });
  });

  describe('updateDraft', () => {
    it('modifies draft fields and refreshes', async () => {
      const draft = makeSkillDraft();
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();

      await store.getState().updateDraft(draft.id, { name: 'updated-name' });

      expect(store.getState().drafts[0].name).toBe('updated-name');
    });
  });

  describe('deleteDraft', () => {
    it('removes draft from list', async () => {
      const draft = makeSkillDraft();
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();
      store.getState().selectDraft(draft.id);

      await store.getState().deleteDraft(draft.id);

      expect(store.getState().drafts).toHaveLength(0);
      expect(store.getState().activeDraftId).toBeNull();
    });
  });

  describe('selectDraft', () => {
    it('sets activeDraftId and clears activePackageId', () => {
      const id = '01942e8f-9000-7000-8000-000000000001' as import('@/types').UUIDv7;
      store.getState().selectDraft(id);

      expect(store.getState().activeDraftId).toBe(id);
      expect(store.getState().activePackageId).toBeNull();
    });
  });

  describe('selectPackage', () => {
    it('sets activePackageId and clears activeDraftId', () => {
      const id = '01942e8f-9000-7000-8000-000000000002' as import('@/types').UUIDv7;
      store.getState().selectPackage(id);

      expect(store.getState().activePackageId).toBe(id);
      expect(store.getState().activeDraftId).toBeNull();
    });
  });

  describe('validateDraft', () => {
    it('sets validationResult with errors for invalid draft', async () => {
      const draft = makeSkillDraft({ name: '', description: '' });
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();

      store.getState().validateDraft(draft.id);

      const result = store.getState().validationResult;
      expect(result).not.toBeNull();
      expect(result!.valid).toBe(false);
      expect(result!.errors.length).toBeGreaterThan(0);
    });

    it('sets valid=true for valid draft', async () => {
      const draft = makeSkillDraft({
        name: 'valid-skill',
        description: 'Valid',
        manifest: makeSkillManifest(),
      });
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();

      store.getState().validateDraft(draft.id);

      const result = store.getState().validationResult;
      expect(result).not.toBeNull();
      expect(result!.valid).toBe(true);
      expect(result!.errors).toHaveLength(0);
    });
  });

  describe('executeDraft', () => {
    it('sets executionResult with completed status', async () => {
      const draft = makeSkillDraft({
        moduleSource: 'exports.execute = async function(ctx) { return "hello"; };',
      });
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();

      await store.getState().executeDraft(draft.id, {});

      const result = store.getState().executionResult;
      expect(result).not.toBeNull();
      expect(result!.status).toBe('completed');
      expect(result!.llmCallCount).toBe(0);
      expect(result!.toolCallCount).toBe(0);
      expect(result!.result).toBe('hello');
    });
  });

  describe('activateDraft', () => {
    it('creates package with ready state', async () => {
      const draft = makeSkillDraft({
        name: 'activatable',
        description: 'Test',
        manifest: makeSkillManifest(),
      });
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();

      await store.getState().activateDraft(draft.id);

      expect(store.getState().packages).toHaveLength(1);
      expect(store.getState().packages[0].lifecycleState).toBe('ready');
      expect(store.getState().packages[0].name).toBe('activatable');
    });

    it('sets error for invalid draft', async () => {
      const draft = makeSkillDraft({ name: '', description: '' });
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();

      await store.getState().activateDraft(draft.id);

      expect(store.getState().error).not.toBeNull();
      expect(store.getState().packages).toHaveLength(0);
    });
  });

  describe('disableSkill', () => {
    it('changes lifecycleState to disabled', async () => {
      const pkg = makeSkillPackage({ lifecycleState: 'installed' });
      await deps.packageRepo.put(pkg);
      deps.skillRegistry.register(pkg);
      await store.getState().loadPackages();

      await store.getState().disableSkill(pkg.id);

      expect(store.getState().packages[0].lifecycleState).toBe('disabled');
    });
  });

  describe('enableSkill', () => {
    it('changes lifecycleState to installed', async () => {
      const pkg = makeSkillPackage({ lifecycleState: 'disabled' });
      await deps.packageRepo.put(pkg);
      await store.getState().loadPackages();

      await store.getState().enableSkill(pkg.id);

      expect(store.getState().packages[0].lifecycleState).toBe('installed');
    });
  });

  describe('exportSkill', () => {
    it('returns serialized JSON', async () => {
      const pkg = makeSkillPackage({ sourceType: 'local' });
      await deps.packageRepo.put(pkg);

      const json = await store.getState().exportSkill(pkg.id);

      expect(typeof json).toBe('string');
      const parsed = JSON.parse(json);
      expect(parsed.formatVersion).toBe('2.0');
      expect(parsed.name).toBe(pkg.name);
    });
  });

  describe('importSkill', () => {
    it('creates new draft from JSON', async () => {
      const exportPkg = makeSkillExportPackage({ name: 'imported-skill' });
      const json = serializeExportPackage(exportPkg);

      await store.getState().importSkill(json);

      expect(store.getState().drafts).toHaveLength(1);
      expect(store.getState().drafts[0].name).toBe('imported-skill');
    });

    it('sets error for invalid JSON', async () => {
      await expect(store.getState().importSkill('not-json')).rejects.toThrow();
      expect(store.getState().error).not.toBeNull();
    });
  });

  describe('searchMarketplace', () => {
    it('returns empty results with noop adapter', async () => {
      await store.getState().searchMarketplace('test');

      const results = store.getState().marketplaceSearchResults;
      expect(results).not.toBeNull();
      expect(results!.results).toHaveLength(0);
      expect(results!.totalCount).toBe(0);
    });
  });

  describe('installMarketplaceSkill', () => {
    it('sets error when repository source is not configured', async () => {
      await store.getState().installMarketplaceSkill('src-001', 'test-skill');

      expect(store.getState().error).not.toBeNull();
      expect(store.getState().marketplaceInstallLoading).toBe(false);
    });
  });

  describe('forkSkill', () => {
    it('creates draft from package', async () => {
      const pkg = makeSkillPackage({
        name: 'forkable-skill',
        sourceType: 'marketplace',
        lifecycleState: 'installed',
      });
      await deps.packageRepo.put(pkg);

      await store.getState().forkSkill(pkg.id);

      expect(store.getState().drafts).toHaveLength(1);
      expect(store.getState().drafts[0].name).toBe('forkable-skill');
      expect(store.getState().drafts[0].sourceType).toBe('local');
      expect(store.getState().activeDraftId).toBe(store.getState().drafts[0].id);
    });
  });

  describe('repository source management', () => {
    it('loadRepositorySources bootstraps official source when empty', async () => {
      await store.getState().loadRepositorySources();

      const sources = store.getState().repositorySources;
      expect(sources).toHaveLength(1);
      expect(sources[0].isOfficial).toBe(true);
      expect(sources[0].kind).toBe('official');
      expect(sources[0].label).toBe('Official OS Loop AI');
    });

    it('addRepositorySource adds a custom source', async () => {
      await store.getState().loadRepositorySources();
      await store.getState().addRepositorySource('https://github.com/test/repo', 'Test Repo');

      const sources = store.getState().repositorySources;
      const custom = sources.find((s) => s.kind === 'custom');
      expect(custom).toBeDefined();
      expect(custom!.label).toBe('Test Repo');
      expect(custom!.remoteUrl).toBe('https://github.com/test/repo');
      expect(custom!.enabled).toBe(true);
    });

    it('removeRepositorySource removes a custom source', async () => {
      await store.getState().loadRepositorySources();
      await store.getState().addRepositorySource('https://github.com/test/repo', 'Test Repo');

      const custom = store.getState().repositorySources.find((s) => s.kind === 'custom')!;
      await store.getState().removeRepositorySource(custom.id);

      const sources = store.getState().repositorySources;
      expect(sources.filter((s) => s.kind === 'custom')).toHaveLength(0);
    });

    it('removeRepositorySource rejects official source', async () => {
      await store.getState().loadRepositorySources();
      const official = store.getState().repositorySources.find((s) => s.isOfficial)!;

      await store.getState().removeRepositorySource(official.id);

      expect(store.getState().error).not.toBeNull();
      expect(store.getState().repositorySources.some((s) => s.isOfficial)).toBe(true);
    });

    it('enableRepositorySource sets enabled to true', async () => {
      await store.getState().loadRepositorySources();
      await store.getState().addRepositorySource('https://github.com/test/repo', 'Test');
      const custom = store.getState().repositorySources.find((s) => s.kind === 'custom')!;

      await store.getState().disableRepositorySource(custom.id);
      expect(store.getState().repositorySources.find((s) => s.id === custom.id)!.enabled).toBe(false);

      await store.getState().enableRepositorySource(custom.id);
      expect(store.getState().repositorySources.find((s) => s.id === custom.id)!.enabled).toBe(true);
    });

    it('disableRepositorySource sets enabled to false', async () => {
      await store.getState().loadRepositorySources();
      await store.getState().addRepositorySource('https://github.com/test/repo', 'Test');
      const custom = store.getState().repositorySources.find((s) => s.kind === 'custom')!;

      await store.getState().disableRepositorySource(custom.id);

      expect(store.getState().repositorySources.find((s) => s.id === custom.id)!.enabled).toBe(false);
    });
  });

  describe('error handling', () => {
    it('sets error when operation fails', async () => {
      const nonExistentId = '01942e8f-9000-7000-8000-999999999999' as import('@/types').UUIDv7;

      await store.getState().activateDraft(nonExistentId);

      expect(store.getState().error).not.toBeNull();
    });
  });
});
