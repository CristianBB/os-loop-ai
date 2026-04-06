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
import { buildFromLegacyPackage } from './skill-test-helpers';
import { serializeExportPackage } from '@/lib/skills/skill-import-export-service';

let deps: SkillStoreDeps;
let store: StoreApi<SkillStoreState>;

beforeEach(() => {
  deps = createTestSkillStoreDeps();
  store = createSkillStore(deps);
});

describe('skill-store', () => {
  describe('loadPackages (drafts)', () => {
    it('populates packages from repository', async () => {
      const draft = makeSkillDraft();
      await deps.packageRepo.put(draft);

      await store.getState().loadPackages();

      expect(store.getState().packages).toHaveLength(1);
      expect(store.getState().packages[0].id).toBe(draft.id);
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
      expect(store.getState().packages).toHaveLength(1);
      expect(store.getState().activeSkillId).toBe(draft.id);
    });
  });

  describe('updateDraft', () => {
    it('modifies draft fields and refreshes', async () => {
      const draft = makeSkillDraft();
      await deps.packageRepo.put(draft);
      await store.getState().loadPackages();

      await store.getState().updateDraft(draft.id, { name: 'updated-name' });

      expect(store.getState().packages[0].name).toBe('updated-name');
    });
  });

  describe('deleteDraft', () => {
    it('removes draft from list', async () => {
      const draft = makeSkillDraft();
      await deps.packageRepo.put(draft);
      await store.getState().loadPackages();
      store.getState().selectSkill(draft.id);

      await store.getState().deleteDraft(draft.id);

      expect(store.getState().packages).toHaveLength(0);
      expect(store.getState().activeSkillId).toBeNull();
    });
  });

  describe('deleteSkill', () => {
    it('removes an installed skill and clears selection', async () => {
      const pkg = makeSkillPackage();
      await deps.packageRepo.put(pkg);
      await store.getState().loadPackages();
      store.getState().selectSkill(pkg.id);

      await store.getState().deleteSkill(pkg.id);

      expect(store.getState().packages).toHaveLength(0);
      expect(store.getState().activeSkillId).toBeNull();
      expect(store.getState().detailMode).toBe('none');
    });

    it('does not clear selection if deleting a different skill', async () => {
      const pkg1 = makeSkillPackage();
      const pkg2 = makeSkillPackage();
      await deps.packageRepo.put(pkg1);
      await deps.packageRepo.put(pkg2);
      await store.getState().loadPackages();
      store.getState().selectSkill(pkg1.id);

      await store.getState().deleteSkill(pkg2.id);

      expect(store.getState().packages).toHaveLength(1);
      expect(store.getState().activeSkillId).toBe(pkg1.id);
    });
  });

  describe('selectSkill', () => {
    it('sets activeSkillId', () => {
      const id = '01942e8f-9000-7000-8000-000000000001' as import('@/types').UUIDv7;
      store.getState().selectSkill(id);

      expect(store.getState().activeSkillId).toBe(id);
    });
  });

  describe('selectSkill (package)', () => {
    it('sets activeSkillId', () => {
      const id = '01942e8f-9000-7000-8000-000000000002' as import('@/types').UUIDv7;
      store.getState().selectSkill(id);

      expect(store.getState().activeSkillId).toBe(id);
    });
  });

  describe('validateDraft', () => {
    it('sets validationResult with errors for invalid draft', async () => {
      const draft = makeSkillDraft({ name: '', description: '' });
      await deps.packageRepo.put(draft);
      await store.getState().loadPackages();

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
      await deps.packageRepo.put(draft);
      await store.getState().loadPackages();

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
      await deps.packageRepo.put(draft);
      await store.getState().loadPackages();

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
      await deps.packageRepo.put(draft);
      await store.getState().loadPackages();

      await store.getState().activateDraft(draft.id);

      const readyPkgs = store.getState().packages.filter((p) => p.lifecycleState === 'ready');
      expect(readyPkgs).toHaveLength(1);
      expect(readyPkgs[0].lifecycleState).toBe('ready');
      expect(readyPkgs[0].name).toBe('activatable');
    });

    it('sets error for invalid draft', async () => {
      const draft = makeSkillDraft({ name: '', description: '' });
      await deps.packageRepo.put(draft);
      await store.getState().loadPackages();

      await store.getState().activateDraft(draft.id);

      expect(store.getState().error).not.toBeNull();
    });
  });

  describe('disableSkill', () => {
    it('changes lifecycleState to disabled', async () => {
      const pkg = makeSkillPackage({ lifecycleState: 'installed' });
      await deps.packageRepo.put(pkg);
      const { definition, version, instance } = buildFromLegacyPackage(pkg);
      deps.skillRegistry.register(definition, version, instance);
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

      const drafts = store.getState().packages.filter((p) => p.lifecycleState === 'draft');
      expect(drafts).toHaveLength(1);
      expect(drafts[0].name).toBe('imported-skill');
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

      const drafts = store.getState().packages.filter((p) => p.lifecycleState === 'draft');
      expect(drafts).toHaveLength(1);
      expect(drafts[0].name).toBe('forkable-skill');
      expect(drafts[0].sourceType).toBe('local');
      expect(store.getState().activeSkillId).toBe(drafts[0].id);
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

  // --- New domain model (v2) tests ---

  describe('loadFamilies', () => {
    it('starts empty', () => {
      expect(store.getState().families).toHaveLength(0);
      expect(store.getState().familiesLoading).toBe(false);
    });

    it('populates families from definitions', async () => {
      await deps.definitionRepo.put({
        id: '01942e8f-9000-7000-8000-000000000101' as import('@/types').UUIDv7,
        workspaceId: 'default',
        slug: 'my-skill',
        displayName: 'My Skill',
        description: 'Desc',
        sourceType: 'local',
        lifecycleStatus: 'ready',
        latestVersionId: null,
        defaultInstanceId: null,
        tags: [],
        archivedAt: null,
        metadata: {},
        createdAt: '2025-01-01T00:00:00.000Z' as import('@/types').IsoDateString,
        updatedAt: '2025-01-01T00:00:00.000Z' as import('@/types').IsoDateString,
      });

      await store.getState().loadFamilies('default');

      expect(store.getState().families).toHaveLength(1);
      expect(store.getState().families[0].slug).toBe('my-skill');
      expect(store.getState().familiesLoading).toBe(false);
    });

    it('excludes archived definitions', async () => {
      const ts = '2025-01-01T00:00:00.000Z' as import('@/types').IsoDateString;
      await deps.definitionRepo.put({
        id: '01942e8f-9000-7000-8000-000000000102' as import('@/types').UUIDv7,
        workspaceId: 'default',
        slug: 'archived-skill',
        displayName: 'Archived',
        description: 'Archived',
        sourceType: 'local',
        lifecycleStatus: 'archived',
        latestVersionId: null,
        defaultInstanceId: null,
        tags: [],
        archivedAt: ts,
        metadata: {},
        createdAt: ts,
        updatedAt: ts,
      });

      await store.getState().loadFamilies('default');

      expect(store.getState().families).toHaveLength(0);
    });
  });

  describe('createDraftV2', () => {
    it('creates definition + version and populates families', async () => {
      await store.getState().createDraftV2({
        name: 'new-v2-skill',
        description: 'A v2 skill',
        moduleSource: 'export async function execute() { return "ok"; }',
        authorship: { origin: 'user' },
        author: 'test-user',
      });

      expect(store.getState().families).toHaveLength(1);
      expect(store.getState().families[0].slug).toBe('new-v2-skill');
      expect(store.getState().families[0].lifecycleStatus).toBe('draft');
      expect(store.getState().activeDefinitionId).not.toBeNull();
      expect(store.getState().error).toBeNull();
    });
  });

  describe('activateDraftV2', () => {
    it('publishes version and transitions definition to ready', async () => {
      await store.getState().createDraftV2({
        name: 'activatable-v2',
        description: 'Test',
        moduleSource: 'export async function execute() { return "ok"; }',
        manifest: makeSkillManifest(),
        authorship: { origin: 'user' },
        author: 'test-user',
      });

      // Wait for loadFamilyDetail triggered by createDraftV2
      await new Promise((r) => setTimeout(r, 50));

      const detail = store.getState().selectedFamilyDetail;
      expect(detail).not.toBeNull();
      const draftVersion = detail!.versions[0];

      await store.getState().activateDraftV2(draftVersion.skillVersionId);

      // Wait for loadFamilyDetail reload
      await new Promise((r) => setTimeout(r, 50));

      const updatedFamilies = store.getState().families;
      expect(updatedFamilies).toHaveLength(1);
      expect(updatedFamilies[0].lifecycleStatus).toBe('ready');
      expect(store.getState().error).toBeNull();
    });
  });

  describe('selectFamily', () => {
    it('sets activeDefinitionId and loads detail', async () => {
      const defId = '01942e8f-9000-7000-8000-000000000201' as import('@/types').UUIDv7;
      const ts = '2025-01-01T00:00:00.000Z' as import('@/types').IsoDateString;
      await deps.definitionRepo.put({
        id: defId,
        workspaceId: 'default',
        slug: 'selectable',
        displayName: 'Selectable',
        description: 'Desc',
        sourceType: 'local',
        lifecycleStatus: 'ready',
        latestVersionId: null,
        defaultInstanceId: null,
        tags: [],
        archivedAt: null,
        metadata: {},
        createdAt: ts,
        updatedAt: ts,
      });

      store.getState().selectFamily(defId);

      expect(store.getState().activeDefinitionId).toBe(defId);
      expect(store.getState().detailMode).toBe('skill');

      // Wait for async loadFamilyDetail
      await new Promise((r) => setTimeout(r, 50));

      expect(store.getState().selectedFamilyDetail).not.toBeNull();
      expect(store.getState().selectedFamilyDetail!.family.slug).toBe('selectable');
    });

    it('clears state when deselecting', () => {
      store.getState().selectFamily(null);

      expect(store.getState().activeDefinitionId).toBeNull();
      expect(store.getState().selectedFamilyDetail).toBeNull();
      expect(store.getState().detailMode).toBe('none');
    });
  });

  describe('disableInstance / enableInstance', () => {
    it('disables and re-enables an instance', async () => {
      // Create a draft and activate it (creates an instance)
      await store.getState().createDraftV2({
        name: 'toggle-skill',
        description: 'Test',
        moduleSource: 'export async function execute() { return "ok"; }',
        manifest: makeSkillManifest(),
        authorship: { origin: 'user' },
        author: 'test',
      });
      await new Promise((r) => setTimeout(r, 50));

      const detail = store.getState().selectedFamilyDetail!;
      const versionId = detail.versions[0].skillVersionId;

      await store.getState().activateDraftV2(versionId);
      await new Promise((r) => setTimeout(r, 50));

      // Get the instance
      const updatedDetail = store.getState().selectedFamilyDetail!;
      expect(updatedDetail.instances.length).toBeGreaterThanOrEqual(1);
      const instanceId = updatedDetail.instances[0].skillInstanceId;

      // Disable
      await store.getState().disableInstance(instanceId);
      await new Promise((r) => setTimeout(r, 50));
      const afterDisable = store.getState().selectedFamilyDetail!;
      const disabledInst = afterDisable.instances.find((i) => i.skillInstanceId === instanceId);
      expect(disabledInst!.status).toBe('disabled');

      // Enable
      await store.getState().enableInstance(instanceId);
      await new Promise((r) => setTimeout(r, 50));
      const afterEnable = store.getState().selectedFamilyDetail!;
      const enabledInst = afterEnable.instances.find((i) => i.skillInstanceId === instanceId);
      expect(enabledInst!.status).toBe('ready');
    });
  });
});
