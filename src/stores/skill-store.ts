import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  SkillPackage,
  SkillValidationResult,
  SkillExecutionResult,
  InstalledSkillRecord,
  MarketplaceSearchResult,
  MarketplaceInstallPlan,
  LlmProvider,
  UUIDv7,
  IsoDateString,
  SkillFamilyListItem,
  SkillFamilyDetailView,
  SkillInstanceUpgradeResult,
} from '@/types';
import type {
  SkillPackageRepository,
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  RepositorySourceRepository,
  SecretRecordRepository,
  CredentialBindingRepository,
  OAuthTokenRepository,
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  TransactionRunner,
} from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import type { MarketplaceRepositorySkillRef, MarketplaceRepositorySource } from '@/types/marketplace-repository';
import type { SkillPlatformDeps } from '@/lib/skills/skill-platform-service';
import type { EmbeddingProvider } from '@/types/providers';
import {
  createDraft as authoringCreateDraft,
  updateDraft as authoringUpdateDraft,
  deleteDraft as authoringDeleteDraft,
  type CreateDraftInput,
  type UpdateDraftInput,
} from '@/lib/skills/skill-authoring-service';
import { validateSkillDraft } from '@/lib/skills/skill-validation-service';
import {
  activateSkill,
  disableSkill as lifecycleDisableSkill,
  enableSkill as lifecycleEnableSkill,
} from '@/lib/skills/skill-lifecycle-service';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import {
  createInMemorySkillStorage,
  createPersistentOAuthTokenStore,
  createBrowserOAuthFlowInitiator,
  createInMemoryWasmCache,
} from '@/lib/skills/runtime-adapters';
import { resolveBinding } from '@/lib/vault/vault-management-service';
import {
  exportSkill as ieExportSkill,
  importSkill as ieImportSkill,
  serializeExportPackage,
  deserializeExportPackage,
  exportSkillV2 as ieExportSkillV2,
  importSkillV2 as ieImportSkillV2,
  serializeExportPackage as serializeV2,
  deserializeExportPackage as deserializeV2,
} from '@/lib/skills/skill-import-export-service';
import {
  getSkillFamilyList,
  getSkillFamilyDetail,
  buildInstanceUpgradeResult,
} from '@/lib/skills/skill-query-service';
import {
  createDraftV2 as authoringCreateDraftV2,
} from '@/lib/skills/skill-authoring-service';
import {
  activateSkillV2,
  disableSkillInstance,
  enableSkillInstance,
} from '@/lib/skills/skill-lifecycle-service';
import {
  updateSkillInstanceConfiguration,
  switchSkillInstanceVersion,
} from '@/lib/skills/skill-instance-service';
import {
  searchRepositories as marketplaceSearch,
  createRepositoryInstallPlan as marketplaceCreateInstallPlan,
  approveInstallPlan as marketplaceApproveInstallPlan,
  installFromRepository as marketplaceInstallSkill,
  forkSkill as marketplaceForkSkill,
} from '@/lib/marketplace/marketplace-service';
import {
  getRepositorySources as mgrGetSources,
  addRepositorySource as mgrAddSource,
  removeRepositorySource as mgrRemoveSource,
  enableRepositorySource as mgrEnableSource,
  disableRepositorySource as mgrDisableSource,
  getDefaultOfficialSource,
  OFFICIAL_REPOSITORY_URL,
} from '@/lib/marketplace/repository-source-manager';

export interface SkillStoreDeps {
  packageRepo: SkillPackageRepository;
  installedSkillRepo: InstalledSkillRepository;
  updateRecordRepo: SkillUpdateRecordRepository;
  cachedMetaRepo: MarketplaceCachedMetaRepository;
  repositorySourceRepo: RepositorySourceRepository;
  repositoryAdapter: MarketplaceRepositoryAdapter;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  eventBus: RuntimeEventBus;
  llmProviderResolver: () => Promise<LlmProvider>;
  secretRepo: SecretRecordRepository;
  bindingRepo: CredentialBindingRepository;
  oauthTokenRepo: OAuthTokenRepository;
  definitionRepo: SkillDefinitionRepository;
  versionRepo: SkillVersionRepository;
  instanceRepo: SkillInstanceRepository;
  secretBindingRepo: SecretBindingRepository;
  platformDeps?: SkillPlatformDeps;
  embeddingProvider?: EmbeddingProvider;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  transactionRunner: TransactionRunner;
}

export interface SkillStoreState {
  detailMode: 'none' | 'skill' | 'marketplace';

  packages: SkillPackage[];
  installedRecords: InstalledSkillRecord[];

  activeSkillId: UUIDv7 | null;

  validationResult: SkillValidationResult | null;
  validationLoading: boolean;

  executionResult: SkillExecutionResult | null;
  executionLoading: boolean;

  repositorySources: MarketplaceRepositorySource[];
  repositorySourcesLoading: boolean;

  marketplaceSearchResults: MarketplaceSearchResult | null;
  selectedMarketplaceSkillRef: MarketplaceRepositorySkillRef | null;
  marketplaceInstallPlan: MarketplaceInstallPlan | null;
  marketplaceDetailLoading: boolean;
  marketplaceSearchLoading: boolean;
  marketplaceInstallLoading: boolean;

  // --- New domain model state ---
  families: SkillFamilyListItem[];
  selectedFamilyDetail: SkillFamilyDetailView | null;
  activeDefinitionId: UUIDv7 | null;
  familiesLoading: boolean;

  error: string | null;
  packageConfigErrors: string[];

  loadPackages: () => Promise<void>;
  loadInstalledRecords: () => Promise<void>;
  loadRepositorySources: () => Promise<void>;
  addRepositorySource: (url: string, label: string) => Promise<void>;
  removeRepositorySource: (id: string) => Promise<void>;
  enableRepositorySource: (id: string) => Promise<void>;
  disableRepositorySource: (id: string) => Promise<void>;

  createDraft: (input: CreateDraftInput) => Promise<SkillPackage>;
  updateDraft: (draftId: UUIDv7, changes: UpdateDraftInput) => Promise<void>;
  deleteDraft: (draftId: UUIDv7) => Promise<void>;
  selectSkill: (skillId: UUIDv7 | null) => void;
  selectMarketplaceSkill: (ref: MarketplaceRepositorySkillRef | null) => void;

  validateDraft: (draftId: UUIDv7) => void;
  clearValidation: () => void;

  executeDraft: (draftId: UUIDv7, args: Record<string, unknown>) => Promise<void>;

  activateDraft: (draftId: UUIDv7) => Promise<void>;
  deleteSkill: (skillId: UUIDv7) => Promise<void>;
  disableSkill: (skillId: UUIDv7) => Promise<void>;
  enableSkill: (skillId: UUIDv7) => Promise<void>;

  exportSkill: (skillId: UUIDv7) => Promise<string>;
  importSkill: (json: string) => Promise<void>;

  searchMarketplace: (query: string, page?: number) => Promise<void>;
  loadMarketplaceSkillDetails: (sourceRepositoryId: string, skillSlug: string) => Promise<void>;
  installMarketplaceSkill: (sourceRepositoryId: string, skillSlug: string) => Promise<void>;
  forkSkill: (skillId: UUIDv7) => Promise<void>;
  savePackageConfig: (skillId: UUIDv7, config: Record<string, unknown>) => Promise<void>;
  authorizeOAuth: (skillId: UUIDv7, oauthDef: import('@/types/events').SkillSetupOAuthProvider) => Promise<void>;

  // --- New domain model actions ---
  loadFamilies: (workspaceId: string) => Promise<void>;
  loadFamilyDetail: (definitionId: UUIDv7) => Promise<void>;
  selectFamily: (definitionId: UUIDv7 | null) => void;
  createDraftV2: (input: CreateDraftInput) => Promise<void>;
  activateDraftV2: (versionId: UUIDv7) => Promise<void>;
  disableInstance: (instanceId: UUIDv7) => Promise<void>;
  enableInstance: (instanceId: UUIDv7) => Promise<void>;
  switchInstanceVersion: (instanceId: UUIDv7, targetVersionId: UUIDv7) => Promise<SkillInstanceUpgradeResult>;
  updateInstanceConfig: (instanceId: UUIDv7, configValues: Record<string, unknown>, secretBindings?: Array<{ requirementKey: string; vaultSecretRef: string }>) => Promise<void>;
  exportSkillV2: (definitionId: UUIDv7, versionId?: UUIDv7) => Promise<string>;
  importSkillV2: (json: string) => Promise<void>;
}

export function createSkillStore(deps: SkillStoreDeps): StoreApi<SkillStoreState> {
  const {
    packageRepo,
    installedSkillRepo,
    updateRecordRepo,
    cachedMetaRepo,
    repositorySourceRepo,
    repositoryAdapter,
    skillRegistry,
    toolRegistry,
    eventBus,
    llmProviderResolver,
    idGen,
    tsGen,
    definitionRepo,
    versionRepo,
    instanceRepo,
    secretBindingRepo,
    transactionRunner,
  } = deps;

  const authoringDeps = { packageRepo, idGen, tsGen };
  const lifecycleDeps = { packageRepo, skillRegistry, toolRegistry, idGen, tsGen };
  const importExportDeps = { packageRepo, idGen, tsGen };
  const queryDeps = { definitionRepo, versionRepo, instanceRepo, secretBindingRepo };
  const v2LifecycleDeps = { definitionRepo, versionRepo, instanceRepo, secretBindingRepo, skillRegistry, toolRegistry, idGen, tsGen, transactionRunner };
  const v2AuthoringDeps = { definitionRepo, versionRepo, instanceRepo, toolRegistry, idGen, tsGen, transactionRunner };
  const v2InstanceDeps = { definitionRepo, versionRepo, instanceRepo, secretBindingRepo, idGen, tsGen, transactionRunner };
  const v2ImportExportDeps = { definitionRepo, versionRepo, idGen, tsGen };
  const repoSourceDeps = { repositorySourceRepo, tsGen };
  const marketplaceDeps = {
    repositoryAdapter,
    repositorySourceRepo,
    installedSkillRepo,
    updateRecordRepo,
    cachedMetaRepo,
    packageRepo,
    skillRegistry,
    toolRegistry,
    platformDeps: deps.platformDeps,
    embeddingProvider: deps.embeddingProvider,
    idGen,
    tsGen,
  };

  return createStore<SkillStoreState>((set, get) => ({
    detailMode: 'none',
    packages: [],
    installedRecords: [],

    // New domain model state
    families: [],
    selectedFamilyDetail: null,
    activeDefinitionId: null,
    familiesLoading: false,

    activeSkillId: null,

    validationResult: null,
    validationLoading: false,

    executionResult: null,
    executionLoading: false,

    repositorySources: [],
    repositorySourcesLoading: false,

    marketplaceSearchResults: null,
    selectedMarketplaceSkillRef: null,
    marketplaceInstallPlan: null,
    marketplaceDetailLoading: false,
    marketplaceSearchLoading: false,
    marketplaceInstallLoading: false,

    error: null,
    packageConfigErrors: [],

    async loadPackages() {
      const packages = await packageRepo.getAll();
      set({ packages });
    },

    async loadInstalledRecords() {
      const installedRecords = await installedSkillRepo.getAll();
      set({ installedRecords });
    },

    async loadRepositorySources() {
      set({ repositorySourcesLoading: true });
      try {
        const existing = await repositorySourceRepo.getByUrl(OFFICIAL_REPOSITORY_URL);
        if (!existing) {
          const official = getDefaultOfficialSource();
          await repositorySourceRepo.put(official);
        }
        const repositorySources = await mgrGetSources(repoSourceDeps);
        set({ repositorySources, repositorySourcesLoading: false, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ repositorySourcesLoading: false, error: msg });
      }
    },

    async addRepositorySource(url: string, label: string) {
      try {
        await mgrAddSource(repoSourceDeps, url, label);
        const repositorySources = await mgrGetSources(repoSourceDeps);
        set({ repositorySources, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async removeRepositorySource(id: string) {
      try {
        await mgrRemoveSource(repoSourceDeps, id);
        const repositorySources = await mgrGetSources(repoSourceDeps);
        set({ repositorySources, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async enableRepositorySource(id: string) {
      try {
        await mgrEnableSource(repoSourceDeps, id);
        const repositorySources = await mgrGetSources(repoSourceDeps);
        set({ repositorySources, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async disableRepositorySource(id: string) {
      try {
        await mgrDisableSource(repoSourceDeps, id);
        const repositorySources = await mgrGetSources(repoSourceDeps);
        set({ repositorySources, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async createDraft(input: CreateDraftInput) {
      try {
        const draft = await authoringCreateDraft(authoringDeps, input);
        const packages = await packageRepo.getAll();
        set({
          packages,
          activeSkillId: draft.id,
          detailMode: 'skill',
          selectedMarketplaceSkillRef: null,
          marketplaceInstallPlan: null,
          error: null,
        });
        return draft;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async updateDraft(draftId: UUIDv7, changes: UpdateDraftInput) {
      try {
        await authoringUpdateDraft(authoringDeps, draftId, changes);
        const packages = await packageRepo.getAll();
        set({ packages, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async deleteDraft(draftId: UUIDv7) {
      try {
        await authoringDeleteDraft(authoringDeps, draftId);
        const packages = await packageRepo.getAll();
        const state = get();
        const newState: Partial<SkillStoreState> = { packages, error: null };
        if (state.activeSkillId === draftId) {
          newState.activeSkillId = null;
          newState.detailMode = 'none';
          newState.validationResult = null;
          newState.executionResult = null;
        }
        set(newState);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    selectSkill(skillId: UUIDv7 | null) {
      set({
        activeSkillId: skillId,
        detailMode: skillId ? 'skill' : 'none',
        selectedMarketplaceSkillRef: null,
        marketplaceInstallPlan: null,
        validationResult: null,
        executionResult: null,
        packageConfigErrors: [],
      });
    },

    selectMarketplaceSkill(ref: MarketplaceRepositorySkillRef | null) {
      set({
        selectedMarketplaceSkillRef: ref,
        detailMode: ref ? 'marketplace' : 'none',
        activeSkillId: null,
        validationResult: null,
        executionResult: null,
        packageConfigErrors: [],
      });
    },

    validateDraft(draftId: UUIDv7) {
      const pkg = get().packages.find((p) => p.id === draftId);
      if (!pkg) {
        set({ error: `Draft not found: ${draftId}` });
        return;
      }
      set({ validationLoading: true });
      const result = validateSkillDraft(pkg, { toolRegistry });
      set({
        validationResult: result,
        validationLoading: false,
        error: null,
      });
    },

    clearValidation() {
      set({ validationResult: null });
    },

    async executeDraft(draftId: UUIDv7, args: Record<string, unknown>) {
      const pkg = get().packages.find((p) => p.id === draftId);
      if (!pkg) {
        set({ error: `Draft not found: ${draftId}` });
        return;
      }

      set({ executionLoading: true, executionResult: null });

      try {
        const llmProvider = await llmProviderResolver();
        const executionId = idGen();
        const runId = idGen();
        const draftResolveBindingFn = async (bindingName: string) =>
          resolveBinding(
            'skill', pkg.id, bindingName,
            deps.bindingRepo, deps.secretRepo,
            { targetType: 'skill', targetId: pkg.id },
            tsGen,
          );

        const result = await executeSkillModule(
          {
            toolRegistry,
            eventBus,
            llmProvider,
            idGen,
            tsGen,
            resolveBindingFn: draftResolveBindingFn,
            storageFns: createInMemorySkillStorage(),
            oauthTokenStore: createPersistentOAuthTokenStore(deps.oauthTokenRepo, pkg.id, tsGen),
            oauthFlowInitiator: createBrowserOAuthFlowInitiator({
              resolveBindingFn: draftResolveBindingFn,
              fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
            }),
            wasmModuleCache: createInMemoryWasmCache(),
            wasmFetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
            fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
          },
          {
            skillId: pkg.id,
            executionId,
            runId,
            args,
            timeout: 30000,
          },
          {
            manifest: pkg.manifest,
            moduleSource: pkg.moduleSource,
            compiledModule: null,
            skillName: pkg.name,
          },
        );
        set({ executionResult: result as SkillExecutionResult, executionLoading: false, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ executionLoading: false, error: msg });
      }
    },

    async activateDraft(draftId: UUIDv7) {
      try {
        await activateSkill(lifecycleDeps, draftId);
        const packages = await packageRepo.getAll();
        set({ packages, activeSkillId: null, detailMode: 'none', error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async deleteSkill(skillId: UUIDv7) {
      try {
        skillRegistry.unregister(skillId);
        await packageRepo.delete(skillId);
        const packages = await packageRepo.getAll();
        const state = get();
        const newState: Partial<SkillStoreState> = { packages, error: null };
        if (state.activeSkillId === skillId) {
          newState.activeSkillId = null;
          newState.detailMode = 'none';
          newState.validationResult = null;
          newState.executionResult = null;
        }
        set(newState);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async disableSkill(skillId: UUIDv7) {
      try {
        await lifecycleDisableSkill(lifecycleDeps, skillId);
        const packages = await packageRepo.getAll();
        set({ packages, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async enableSkill(skillId: UUIDv7) {
      try {
        await lifecycleEnableSkill(lifecycleDeps, skillId);
        const packages = await packageRepo.getAll();
        set({ packages, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async exportSkill(skillId: UUIDv7) {
      try {
        const exportPkg = await ieExportSkill(importExportDeps, skillId);
        const json = serializeExportPackage(exportPkg);
        set({ error: null });
        return json;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async importSkill(json: string) {
      try {
        const exportPkg = deserializeExportPackage(json);
        await ieImportSkill(importExportDeps, exportPkg);
        const packages = await packageRepo.getAll();
        set({ packages, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async searchMarketplace(query: string, page = 1) {
      set({ marketplaceSearchLoading: true });
      try {
        const results = await marketplaceSearch(marketplaceDeps, query, page, 20);
        set({ marketplaceSearchResults: results, marketplaceSearchLoading: false, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ marketplaceSearchLoading: false, error: msg });
      }
    },

    async loadMarketplaceSkillDetails(sourceRepositoryId: string, skillSlug: string) {
      set({
        marketplaceDetailLoading: true,
        marketplaceInstallPlan: null,
        detailMode: 'marketplace',
      });
      try {
        const plan = await marketplaceCreateInstallPlan(marketplaceDeps, sourceRepositoryId, skillSlug);
        set({
          selectedMarketplaceSkillRef: plan.skillRef,
          marketplaceInstallPlan: plan,
          marketplaceDetailLoading: false,
          error: null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({
          marketplaceDetailLoading: false,
          selectedMarketplaceSkillRef: null,
          marketplaceInstallPlan: null,
          error: msg,
        });
      }
    },

    async installMarketplaceSkill(sourceRepositoryId: string, skillSlug: string) {
      set({ marketplaceInstallLoading: true });
      try {
        const plan = get().marketplaceInstallPlan
          ?? await marketplaceCreateInstallPlan(marketplaceDeps, sourceRepositoryId, skillSlug);
        await marketplaceInstallSkill(
          marketplaceDeps,
          sourceRepositoryId,
          skillSlug,
          'latest',
          marketplaceApproveInstallPlan(plan),
        );
        const packages = await packageRepo.getAll();
        const installedRecords = await installedSkillRepo.getAll();
        set({
          packages,
          installedRecords,
          marketplaceInstallLoading: false,
          detailMode: 'skill',
          selectedMarketplaceSkillRef: null,
          marketplaceInstallPlan: null,
          activeSkillId: packages[packages.length - 1]?.id ?? null,
          error: null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ marketplaceInstallLoading: false, error: msg });
      }
    },

    async forkSkill(skillId: UUIDv7) {
      try {
        const draft = await marketplaceForkSkill(marketplaceDeps, skillId);
        const packages = await packageRepo.getAll();
        set({
          packages,
          activeSkillId: draft.id,
          selectedMarketplaceSkillRef: null,
          detailMode: 'skill',
          error: null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async savePackageConfig(skillId: UUIDv7, config: Record<string, unknown>) {
      try {
        const pkg = await packageRepo.get(skillId);
        if (!pkg) {
          throw new Error(`Skill package not found: ${skillId}`);
        }

        const validationErrors = validateConfiguration(pkg.configSchema, config);
        if (validationErrors.length > 0) {
          set({ packageConfigErrors: validationErrors, error: null });
          return;
        }

        const lifecycleState = pkg.configSchema ? 'configured' : pkg.lifecycleState;
        await packageRepo.put({
          ...pkg,
          config,
          lifecycleState,
          updatedAt: tsGen(),
        });

        const packages = await packageRepo.getAll();
        set({
          packages,
          packageConfigErrors: [],
          error: null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async authorizeOAuth(skillId: UUIDv7, oauthDef) {
      try {
        const oauthResolveBindingFn = async (bindingName: string) =>
          resolveBinding(
            'skill', skillId, bindingName,
            deps.bindingRepo, deps.secretRepo,
            { targetType: 'skill', targetId: skillId },
            tsGen,
          );

        const tokenStore = createPersistentOAuthTokenStore(deps.oauthTokenRepo, skillId, tsGen);
        const flowInitiator = createBrowserOAuthFlowInitiator({
          resolveBindingFn: oauthResolveBindingFn,
          fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
        });

        const result = await flowInitiator.startFlow(oauthDef as import('@/types/skill-manifest').SkillOAuthDefinition);
        await tokenStore.storeToken(oauthDef.providerId, result);
        set({ error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    // --- New domain model actions ---

    async loadFamilies(workspaceId: string) {
      set({ familiesLoading: true });
      try {
        const families = await getSkillFamilyList(queryDeps, workspaceId);
        set({ families, familiesLoading: false, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ familiesLoading: false, error: msg });
      }
    },

    async loadFamilyDetail(definitionId: UUIDv7) {
      try {
        const detail = await getSkillFamilyDetail(queryDeps, 'default', definitionId);
        set({ selectedFamilyDetail: detail, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ selectedFamilyDetail: null, error: msg });
      }
    },

    selectFamily(definitionId: UUIDv7 | null) {
      if (definitionId) {
        set({
          activeDefinitionId: definitionId,
          detailMode: 'skill',
          activeSkillId: null,
          selectedMarketplaceSkillRef: null,
          marketplaceInstallPlan: null,
          validationResult: null,
          executionResult: null,
          packageConfigErrors: [],
        });
        // Trigger detail load
        get().loadFamilyDetail(definitionId);
      } else {
        set({
          activeDefinitionId: null,
          selectedFamilyDetail: null,
          detailMode: 'none',
        });
      }
    },

    async createDraftV2(input: CreateDraftInput) {
      try {
        const result = await authoringCreateDraftV2(v2AuthoringDeps, input);
        const families = await getSkillFamilyList(queryDeps, 'default');
        set({
          families,
          activeDefinitionId: result.definitionId,
          detailMode: 'skill',
          error: null,
        });
        get().loadFamilyDetail(result.definitionId);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async activateDraftV2(versionId: UUIDv7) {
      try {
        await activateSkillV2(v2LifecycleDeps, versionId);
        const families = await getSkillFamilyList(queryDeps, 'default');
        const state = get();
        set({ families, error: null });
        if (state.activeDefinitionId) {
          get().loadFamilyDetail(state.activeDefinitionId);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async disableInstance(instanceId: UUIDv7) {
      try {
        await disableSkillInstance(v2LifecycleDeps, instanceId);
        const families = await getSkillFamilyList(queryDeps, 'default');
        const state = get();
        set({ families, error: null });
        if (state.activeDefinitionId) {
          get().loadFamilyDetail(state.activeDefinitionId);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async enableInstance(instanceId: UUIDv7) {
      try {
        await enableSkillInstance(v2LifecycleDeps, instanceId);
        const families = await getSkillFamilyList(queryDeps, 'default');
        const state = get();
        set({ families, error: null });
        if (state.activeDefinitionId) {
          get().loadFamilyDetail(state.activeDefinitionId);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async switchInstanceVersion(instanceId: UUIDv7, targetVersionId: UUIDv7) {
      try {
        await switchSkillInstanceVersion(v2InstanceDeps, instanceId, targetVersionId);
        const upgradeResult = await buildInstanceUpgradeResult(queryDeps, instanceId, targetVersionId);
        const families = await getSkillFamilyList(queryDeps, 'default');
        const state = get();
        set({ families, error: null });
        if (state.activeDefinitionId) {
          get().loadFamilyDetail(state.activeDefinitionId);
        }
        return upgradeResult;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async updateInstanceConfig(instanceId: UUIDv7, configValues: Record<string, unknown>, secretBindings?) {
      try {
        await updateSkillInstanceConfiguration(v2InstanceDeps, {
          instanceId,
          configValues,
          secretBindings,
        });
        const families = await getSkillFamilyList(queryDeps, 'default');
        const state = get();
        set({ families, error: null });
        if (state.activeDefinitionId) {
          get().loadFamilyDetail(state.activeDefinitionId);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },

    async exportSkillV2(definitionId: UUIDv7, versionId?: UUIDv7) {
      try {
        const exportPkg = await ieExportSkillV2(v2ImportExportDeps, definitionId, versionId);
        const json = serializeV2(exportPkg);
        set({ error: null });
        return json;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async importSkillV2(json: string) {
      try {
        const exportPkg = deserializeV2(json);
        await ieImportSkillV2(v2ImportExportDeps, exportPkg);
        const families = await getSkillFamilyList(queryDeps, 'default');
        set({ families, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },
  }));
}

function validateConfiguration(
  schema: Record<string, unknown> | null,
  config: Record<string, unknown>,
): string[] {
  if (!schema) {
    return [];
  }

  const typedSchema = schema as {
    type?: string;
    required?: string[];
    properties?: Record<string, { type?: string; enum?: unknown[] }>;
  };

  if (typedSchema.type !== 'object') {
    return ['Configuration schema must be an object schema'];
  }

  const errors: string[] = [];
  const required = typedSchema.required ?? [];
  const properties = typedSchema.properties ?? {};

  for (const requiredKey of required) {
    const value = config[requiredKey];
    if (value === undefined || value === null || value === '') {
      errors.push(`Missing required field: ${requiredKey}`);
    }
  }

  for (const [field, fieldSchema] of Object.entries(properties)) {
    const value = config[field];
    if (value === undefined || value === null) {
      continue;
    }

    if (fieldSchema.type === 'string' && typeof value !== 'string') {
      errors.push(`Field "${field}" must be a string`);
    }
    if (fieldSchema.type === 'number' && typeof value !== 'number') {
      errors.push(`Field "${field}" must be a number`);
    }
    if (fieldSchema.type === 'boolean' && typeof value !== 'boolean') {
      errors.push(`Field "${field}" must be a boolean`);
    }

    if (Array.isArray(fieldSchema.enum) && fieldSchema.enum.length > 0 && !fieldSchema.enum.includes(value)) {
      errors.push(`Field "${field}" must be one of: ${fieldSchema.enum.join(', ')}`);
    }
  }

  return errors;
}
