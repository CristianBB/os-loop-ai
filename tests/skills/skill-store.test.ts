import { describe, it, expect, beforeEach } from 'vitest';
import { createSkillStore, type SkillStoreDeps } from '@/stores/skill-store';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import {
  createTestSkillStoreDeps,
  makeSkillDraft,
  makeSkillPackage,
  makeSkillManifest,
  makeMarketplaceSkillDetails,
  makeSkillExportPackage,
  makeMarketplaceSkillRef,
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
        steps: [{ type: 'return', value: 'done' }],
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
    it('sets executionResult with stepResults', async () => {
      const draft = makeSkillDraft({
        steps: [{ type: 'return', value: 'hello' }],
      });
      await deps.draftRepo.put(draft);
      await store.getState().loadDrafts();

      await store.getState().executeDraft(draft.id, {});

      const result = store.getState().executionResult;
      expect(result).not.toBeNull();
      expect(result!.status).toBe('completed');
      expect(result!.stepResults).toHaveLength(1);
      expect(result!.stepResults[0].stepType).toBe('return');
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
      expect(parsed.formatVersion).toBe('1.0');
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
    it('populates searchResults', async () => {
      const ref = makeMarketplaceSkillRef({ name: 'found-skill' });
      deps = createTestSkillStoreDeps({
        remoteAdapterConfig: {
          searchResults: {
            query: 'test',
            results: [ref],
            totalCount: 1,
            page: 1,
            pageSize: 20,
          },
        },
      });
      store = createSkillStore(deps);

      await store.getState().searchMarketplace('test');

      const results = store.getState().marketplaceSearchResults;
      expect(results).not.toBeNull();
      expect(results!.results).toHaveLength(1);
      expect(results!.results[0].name).toBe('found-skill');
    });
  });

  describe('installMarketplaceSkill', () => {
    it('creates package and installed record', async () => {
      const ref = makeMarketplaceSkillRef({ marketplaceId: 'mp-install-001' });
      const details = makeMarketplaceSkillDetails({ ref, latestVersion: '1.0.0' });
      const exportPkg = makeSkillExportPackage({ name: ref.name, version: '1.0.0' });

      deps = createTestSkillStoreDeps({
        remoteAdapterConfig: {
          skillDetails: details,
          skillPackage: exportPkg,
        },
      });
      store = createSkillStore(deps);

      await store.getState().installMarketplaceSkill('mp-install-001');

      expect(store.getState().packages).toHaveLength(1);
      expect(store.getState().packages[0].sourceType).toBe('marketplace');
      expect(store.getState().installedRecords).toHaveLength(1);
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

  describe('error handling', () => {
    it('sets error when operation fails', async () => {
      const nonExistentId = '01942e8f-9000-7000-8000-999999999999' as import('@/types').UUIDv7;

      await store.getState().activateDraft(nonExistentId);

      expect(store.getState().error).not.toBeNull();
    });
  });
});
