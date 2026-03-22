import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  SkillDraft,
  SkillPackage,
  SkillValidationResult,
  SkillExecutionResult,
  InstalledSkillRecord,
  MarketplaceSearchResult,
  MarketplaceInstallPlan,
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
import type { MarketplaceSkillDetails } from '@/lib/marketplace/marketplace-remote-adapter';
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
  detailMode: 'none' | 'draft' | 'package' | 'marketplace';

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
  selectedMarketplaceSkillId: string | null;
  marketplaceSkillDetails: MarketplaceSkillDetails | null;
  marketplaceInstallPlan: MarketplaceInstallPlan | null;
  marketplaceDetailLoading: boolean;
  marketplaceSearchLoading: boolean;
  marketplaceInstallLoading: boolean;

  error: string | null;
  packageConfigErrors: string[];
  draftValidationStateById: Record<UUIDv7, 'draft' | 'validation_failed' | 'ready'>;

  loadDrafts: () => Promise<void>;
  loadPackages: () => Promise<void>;
  loadInstalledRecords: () => Promise<void>;

  createDraft: (input: CreateDraftInput) => Promise<SkillDraft>;
  updateDraft: (draftId: UUIDv7, changes: UpdateDraftInput) => Promise<void>;
  deleteDraft: (draftId: UUIDv7) => Promise<void>;
  selectDraft: (draftId: UUIDv7 | null) => void;
  selectPackage: (packageId: UUIDv7 | null) => void;
  selectMarketplaceSkill: (marketplaceId: string | null) => void;

  validateDraft: (draftId: UUIDv7) => void;
  clearValidation: () => void;

  executeDraft: (draftId: UUIDv7, args: Record<string, unknown>) => Promise<void>;

  activateDraft: (draftId: UUIDv7) => Promise<void>;
  disableSkill: (skillId: UUIDv7) => Promise<void>;
  enableSkill: (skillId: UUIDv7) => Promise<void>;

  exportSkill: (skillId: UUIDv7) => Promise<string>;
  importSkill: (json: string) => Promise<void>;

  searchMarketplace: (query: string, page?: number) => Promise<void>;
  loadMarketplaceSkillDetails: (marketplaceId: string) => Promise<void>;
  installMarketplaceSkill: (marketplaceId: string) => Promise<void>;
  forkSkill: (skillId: UUIDv7) => Promise<void>;
  savePackageConfig: (skillId: UUIDv7, config: Record<string, unknown>) => Promise<void>;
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
    detailMode: 'none',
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
    selectedMarketplaceSkillId: null,
    marketplaceSkillDetails: null,
    marketplaceInstallPlan: null,
    marketplaceDetailLoading: false,
    marketplaceSearchLoading: false,
    marketplaceInstallLoading: false,

    error: null,
    packageConfigErrors: [],
    draftValidationStateById: {},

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
        set({
          drafts,
          activeDraftId: draft.id,
          detailMode: 'draft',
          selectedMarketplaceSkillId: null,
          marketplaceSkillDetails: null,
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
          newState.detailMode = state.activePackageId ? 'package' : 'none';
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
        detailMode: draftId ? 'draft' : 'none',
        selectedMarketplaceSkillId: null,
        marketplaceSkillDetails: null,
        marketplaceInstallPlan: null,
        validationResult: null,
        executionResult: null,
        packageConfigErrors: [],
      });
    },

    selectPackage(packageId: UUIDv7 | null) {
      set({
        activePackageId: packageId,
        activeDraftId: null,
        detailMode: packageId ? 'package' : 'none',
        selectedMarketplaceSkillId: null,
        marketplaceSkillDetails: null,
        marketplaceInstallPlan: null,
        validationResult: null,
        executionResult: null,
        packageConfigErrors: [],
      });
    },

    selectMarketplaceSkill(marketplaceId: string | null) {
      set({
        selectedMarketplaceSkillId: marketplaceId,
        detailMode: marketplaceId ? 'marketplace' : 'none',
        activeDraftId: null,
        activePackageId: null,
        validationResult: null,
        executionResult: null,
        packageConfigErrors: [],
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
      set((state) => ({
        validationResult: result,
        validationLoading: false,
        error: null,
        draftValidationStateById: {
          ...state.draftValidationStateById,
          [draftId]: result.valid ? 'ready' : 'validation_failed',
        },
      }));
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
        set({ drafts, packages, activeDraftId: null, detailMode: 'none', error: null });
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

    async loadMarketplaceSkillDetails(marketplaceId: string) {
      set({
        marketplaceDetailLoading: true,
        marketplaceInstallPlan: null,
        selectedMarketplaceSkillId: marketplaceId,
        detailMode: 'marketplace',
      });
      try {
        const [details, plan] = await Promise.all([
          marketplaceDeps.remoteAdapter.getSkillDetails(marketplaceId),
          marketplaceCreateInstallPlan(marketplaceDeps, marketplaceId),
        ]);
        set({
          marketplaceSkillDetails: details,
          marketplaceInstallPlan: plan,
          marketplaceDetailLoading: false,
          error: null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({
          marketplaceDetailLoading: false,
          marketplaceSkillDetails: null,
          marketplaceInstallPlan: null,
          error: msg,
        });
      }
    },

    async installMarketplaceSkill(marketplaceId: string) {
      set({ marketplaceInstallLoading: true });
      try {
        const plan = get().marketplaceInstallPlan
          ?? await marketplaceCreateInstallPlan(marketplaceDeps, marketplaceId);
        await marketplaceInstallSkill(
          marketplaceDeps,
          marketplaceId,
          marketplaceApproveInstallPlan(plan),
        );
        const packages = await packageRepo.getAll();
        const installedRecords = await installedSkillRepo.getAll();
        set({
          packages,
          installedRecords,
          marketplaceInstallLoading: false,
          detailMode: 'package',
          selectedMarketplaceSkillId: null,
          marketplaceSkillDetails: null,
          marketplaceInstallPlan: null,
          activePackageId: packages[packages.length - 1]?.id ?? null,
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
        const drafts = await draftRepo.getAll();
        set({
          drafts,
          activeDraftId: draft.id,
          activePackageId: null,
          selectedMarketplaceSkillId: null,
          detailMode: 'draft',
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
