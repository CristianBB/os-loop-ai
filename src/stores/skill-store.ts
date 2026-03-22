import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  SkillDraft,
  SkillPackage,
  SkillValidationResult,
  SkillExecutionResult,
  InstalledSkillRecord,
  MarketplaceSearchResult,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type {
  SkillDraftRepository,
  SkillPackageRepository,
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
} from '@/lib/db/repositories/interfaces';
import type { SkillRegistry } from '@/lib/skills/skill-registry';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { MarketplaceRemoteAdapter } from '@/lib/marketplace/marketplace-remote-adapter';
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
import { executeSkill } from '@/lib/skills/skill-execution-service';
import {
  exportSkill as ieExportSkill,
  importSkill as ieImportSkill,
  serializeExportPackage,
  deserializeExportPackage,
} from '@/lib/skills/skill-import-export-service';
import {
  search as marketplaceSearch,
  createInstallPlan as marketplaceCreateInstallPlan,
  approveInstallPlan as marketplaceApproveInstallPlan,
  installSkill as marketplaceInstallSkill,
  forkSkill as marketplaceForkSkill,
} from '@/lib/marketplace/marketplace-service';

export interface SkillStoreDeps {
  draftRepo: SkillDraftRepository;
  packageRepo: SkillPackageRepository;
  installedSkillRepo: InstalledSkillRepository;
  updateRecordRepo: SkillUpdateRecordRepository;
  cachedMetaRepo: MarketplaceCachedMetaRepository;
  marketplaceRemoteAdapter: MarketplaceRemoteAdapter;
  skillRegistry: SkillRegistry;
  toolRegistry: ToolRegistry;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface SkillStoreState {
  drafts: SkillDraft[];
  packages: SkillPackage[];
  installedRecords: InstalledSkillRecord[];

  activeDraftId: UUIDv7 | null;
  activePackageId: UUIDv7 | null;

  validationResult: SkillValidationResult | null;
  validationLoading: boolean;

  executionResult: SkillExecutionResult | null;
  executionLoading: boolean;

  marketplaceSearchResults: MarketplaceSearchResult | null;
  marketplaceSearchLoading: boolean;
  marketplaceInstallLoading: boolean;

  error: string | null;

  loadDrafts: () => Promise<void>;
  loadPackages: () => Promise<void>;
  loadInstalledRecords: () => Promise<void>;

  createDraft: (input: CreateDraftInput) => Promise<SkillDraft>;
  updateDraft: (draftId: UUIDv7, changes: UpdateDraftInput) => Promise<void>;
  deleteDraft: (draftId: UUIDv7) => Promise<void>;
  selectDraft: (draftId: UUIDv7 | null) => void;
  selectPackage: (packageId: UUIDv7 | null) => void;

  validateDraft: (draftId: UUIDv7) => void;
  clearValidation: () => void;

  executeDraft: (draftId: UUIDv7, args: Record<string, unknown>) => Promise<void>;

  activateDraft: (draftId: UUIDv7) => Promise<void>;
  disableSkill: (skillId: UUIDv7) => Promise<void>;
  enableSkill: (skillId: UUIDv7) => Promise<void>;

  exportSkill: (skillId: UUIDv7) => Promise<string>;
  importSkill: (json: string) => Promise<void>;

  searchMarketplace: (query: string, page?: number) => Promise<void>;
  installMarketplaceSkill: (marketplaceId: string) => Promise<void>;
  forkSkill: (skillId: UUIDv7) => Promise<void>;
}

export function createSkillStore(deps: SkillStoreDeps): StoreApi<SkillStoreState> {
  const {
    draftRepo,
    packageRepo,
    installedSkillRepo,
    updateRecordRepo,
    cachedMetaRepo,
    marketplaceRemoteAdapter,
    skillRegistry,
    toolRegistry,
    eventBus,
    idGen,
    tsGen,
  } = deps;

  const authoringDeps = { draftRepo, idGen, tsGen };
  const lifecycleDeps = { draftRepo, packageRepo, skillRegistry, toolRegistry, idGen, tsGen };
  const importExportDeps = { draftRepo, packageRepo, idGen, tsGen };
  const marketplaceDeps = {
    remoteAdapter: marketplaceRemoteAdapter,
    installedSkillRepo,
    updateRecordRepo,
    cachedMetaRepo,
    packageRepo,
    draftRepo,
    skillRegistry,
    toolRegistry,
    idGen,
    tsGen,
  };

  return createStore<SkillStoreState>((set, get) => ({
    drafts: [],
    packages: [],
    installedRecords: [],

    activeDraftId: null,
    activePackageId: null,

    validationResult: null,
    validationLoading: false,

    executionResult: null,
    executionLoading: false,

    marketplaceSearchResults: null,
    marketplaceSearchLoading: false,
    marketplaceInstallLoading: false,

    error: null,

    async loadDrafts() {
      const drafts = await draftRepo.getAll();
      set({ drafts });
    },

    async loadPackages() {
      const packages = await packageRepo.getAll();
      set({ packages });
    },

    async loadInstalledRecords() {
      const installedRecords = await installedSkillRepo.getAll();
      set({ installedRecords });
    },

    async createDraft(input: CreateDraftInput) {
      try {
        const draft = await authoringCreateDraft(authoringDeps, input);
        const drafts = await draftRepo.getAll();
        set({ drafts, activeDraftId: draft.id, error: null });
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
        const drafts = await draftRepo.getAll();
        set({ drafts, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async deleteDraft(draftId: UUIDv7) {
      try {
        await authoringDeleteDraft(authoringDeps, draftId);
        const drafts = await draftRepo.getAll();
        const state = get();
        const newState: Partial<SkillStoreState> = { drafts, error: null };
        if (state.activeDraftId === draftId) {
          newState.activeDraftId = null;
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

    selectDraft(draftId: UUIDv7 | null) {
      set({
        activeDraftId: draftId,
        activePackageId: null,
        validationResult: null,
        executionResult: null,
      });
    },

    selectPackage(packageId: UUIDv7 | null) {
      set({
        activePackageId: packageId,
        activeDraftId: null,
        validationResult: null,
        executionResult: null,
      });
    },

    validateDraft(draftId: UUIDv7) {
      const draft = get().drafts.find((d) => d.id === draftId);
      if (!draft) {
        set({ error: `Draft not found: ${draftId}` });
        return;
      }
      set({ validationLoading: true });
      const result = validateSkillDraft(draft, { toolRegistry });
      set({ validationResult: result, validationLoading: false, error: null });
    },

    clearValidation() {
      set({ validationResult: null });
    },

    async executeDraft(draftId: UUIDv7, args: Record<string, unknown>) {
      const draft = get().drafts.find((d) => d.id === draftId);
      if (!draft) {
        set({ error: `Draft not found: ${draftId}` });
        return;
      }

      set({ executionLoading: true, executionResult: null });

      try {
        const executionId = idGen();
        const runId = idGen();
        const result = await executeSkill(
          {
            toolRegistry,
            skillRegistry,
            eventBus,
            idGen,
            tsGen,
            policySet: null,
            maxLoopIterations: 100,
            maxRecursionDepth: 5,
          },
          {
            skillId: draft.id,
            executionId,
            runId,
            args,
            timeout: 30000,
          },
          draft.steps,
        );
        set({ executionResult: result, executionLoading: false, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ executionLoading: false, error: msg });
      }
    },

    async activateDraft(draftId: UUIDv7) {
      try {
        await activateSkill(lifecycleDeps, draftId);
        const drafts = await draftRepo.getAll();
        const packages = await packageRepo.getAll();
        set({ drafts, packages, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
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
        const drafts = await draftRepo.getAll();
        set({ drafts, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
        throw err;
      }
    },

    async searchMarketplace(query: string, page = 1) {
      set({ marketplaceSearchLoading: true });
      try {
        const results = await marketplaceSearch(marketplaceDeps, query, null, page, 20);
        set({ marketplaceSearchResults: results, marketplaceSearchLoading: false, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ marketplaceSearchLoading: false, error: msg });
      }
    },

    async installMarketplaceSkill(marketplaceId: string) {
      set({ marketplaceInstallLoading: true });
      try {
        const plan = await marketplaceCreateInstallPlan(marketplaceDeps, marketplaceId);
        await marketplaceInstallSkill(
          marketplaceDeps,
          marketplaceId,
          marketplaceApproveInstallPlan(plan),
        );
        const packages = await packageRepo.getAll();
        const installedRecords = await installedSkillRepo.getAll();
        set({ packages, installedRecords, marketplaceInstallLoading: false, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ marketplaceInstallLoading: false, error: msg });
      }
    },

    async forkSkill(skillId: UUIDv7) {
      try {
        const draft = await marketplaceForkSkill(marketplaceDeps, skillId);
        const drafts = await draftRepo.getAll();
        set({ drafts, activeDraftId: draft.id, error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ error: msg });
      }
    },
  }));
}
