import type {
  UUIDv7,
  IsoDateString,
  ScheduledTask,
  ScheduledRun,
} from '@/types';
import type {
  AgentDocumentRepository,
  AgentRunRepository,
  AgentRunStepRepository,
  ConversationSessionRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
  MemoryEntryRepository,
  SkillPackageRepository,
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  MarketplaceSkillEmbeddingCacheRepository,
  RepositorySourceRepository,
  ScheduledRunRepository,
  SecretRecordRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  ScheduledTaskRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { loadAgentStateBundle } from '@/lib/agent/services/agent-state-bundle';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import {
  createLocalDatetimeHandler,
  createLocalStorageInspectorHandler,
  createSelfModifyDocumentHandler,
  createMemoryWriteHandler,
  createSkillExecuteHandler,
  createMarketplaceSearchHandler,
  createSkillInstallHandler,
  createSkillGenerateLocalHandler,
  createSkillUpdateLocalHandler,
  createRequestApprovalHandler,
  createConversationCompactHandler,
  createSchedulerManageHandler,
} from '@/lib/tools';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import { createMarketplaceHandler } from '@/lib/marketplace/marketplace-handler';
import type { EmbeddingProvider, ConversationMessage } from '@/types';
import { resolveLlmProvider } from '@/lib/runtime/resolve-llm-provider';
import { buildRuntimeCapabilitySnapshot, resolveOnboardingStage } from '@/lib/runtime/runtime-capability-snapshot';
import { applySelfModification } from '@/lib/runtime/self-modification-service';
import type { AgentChangeLogRepository } from '@/lib/db/repositories/interfaces';
import { createSessionForScheduledTask } from './scheduler-session-service';
import {
  createScheduledTask as buildScheduledTask,
  computeNextRunAt,
} from '../core/scheduler-service';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import { generateSkill, generateSkillWithContext } from '@/lib/skills/skill-generation-service';
import { updateSkillWithLlm } from '@/lib/skills/skill-update-service';
import {
  createInMemorySkillStorage,
  createInMemoryOAuthTokenStore,
  createPendingOAuthFlowInitiator,
  createInMemoryWasmCache,
} from '@/lib/skills/runtime-adapters';
import { createApprovalRequest } from '@/lib/runtime/approval-workflow-service';
import { runCompaction } from '@/lib/conversations/compaction-service';
import type { CompactionConfig, Summarizer } from '@/lib/conversations/compaction-service';

export interface SchedulerRuntimeRunnerDeps {
  agentId: UUIDv7;
  eventBus: RuntimeEventBus;
  agentDocumentRepo: AgentDocumentRepository;
  runRepo: AgentRunRepository;
  runStepRepo: AgentRunStepRepository;
  sessionRepo: ConversationSessionRepository;
  messageRepo: ConversationMessageRepository;
  checkpointRepo: CheckpointSummaryRepository;
  memoryRepo: MemoryEntryRepository;
  packageRepo: SkillPackageRepository;
  installedSkillRepo: InstalledSkillRepository;
  updateRecordRepo: SkillUpdateRecordRepository;
  cachedMetaRepo: MarketplaceCachedMetaRepository;
  embeddingCacheRepo?: MarketplaceSkillEmbeddingCacheRepository;
  repositorySourceRepo?: RepositorySourceRepository;
  repositoryAdapter?: MarketplaceRepositoryAdapter;
  scheduledRunRepo: ScheduledRunRepository;
  embeddingProvider: EmbeddingProvider;
  approvalRequestRepo?: ApprovalRequestRepository;
  approvalDecisionRepo?: ApprovalDecisionRepository;
  changeLogRepo: AgentChangeLogRepository;
  secretRepo: SecretRecordRepository;
  definitionRepo?: SkillDefinitionRepository;
  versionRepo?: SkillVersionRepository;
  instanceRepo?: SkillInstanceRepository;
  scheduledTaskRepo?: ScheduledTaskRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

function createNoopSchedulerRepoSourceRepo(): RepositorySourceRepository {
  return {
    async get() { return undefined; },
    async getAll() { return []; },
    async put() { return ''; },
    async bulkPut() { return []; },
    async delete() {},
    async count() { return 0; },
    async clear() {},
    async getByUrl() { return undefined; },
    async getEnabled() { return []; },
    async getByKind() { return []; },
  };
}

export function createSchedulerRuntimeRunner(
  deps: SchedulerRuntimeRunnerDeps,
): (task: ScheduledTask, run: ScheduledRun) => Promise<void> {
  const { embeddingProvider } = deps;

  return async (task: ScheduledTask, run: ScheduledRun): Promise<void> => {
    // Create or reuse a dedicated session for this scheduled task
    const sessionId = await createSessionForScheduledTask(
      deps.sessionRepo,
      task,
      deps.idGen,
      deps.tsGen,
    );

    const agentState = await loadAgentStateBundle(deps.agentDocumentRepo);
    const llmProvider = await resolveLlmProvider(agentState.settings, deps.secretRepo);
    const toolRegistry = createToolRegistry();
    const skillRegistry = createSkillRegistry();

    await registerInstalledSkills(skillRegistry, deps.definitionRepo, deps.versionRepo, deps.instanceRepo);

    const marketplaceHandler = createMarketplaceHandler({
      marketplaceServiceDeps: {
        repositoryAdapter: deps.repositoryAdapter ?? createNoopRepositoryAdapter(),
        repositorySourceRepo: deps.repositorySourceRepo ?? createNoopSchedulerRepoSourceRepo(),
        installedSkillRepo: deps.installedSkillRepo,
        updateRecordRepo: deps.updateRecordRepo,
        cachedMetaRepo: deps.cachedMetaRepo,
        packageRepo: deps.packageRepo,
        skillRegistry,
        toolRegistry,
        embeddingProvider: deps.embeddingProvider,
        embeddingCacheRepo: deps.embeddingCacheRepo,
        idGen: deps.idGen,
        tsGen: deps.tsGen,
      },
    });

    // Register built-in tools
    registerDefaultTools(toolRegistry, deps);

    // Register runtime tool handlers
    toolRegistry.register(createSelfModifyDocumentHandler({
      applyPatch: async (documentType, patch) => {
        const result = await applySelfModification(
          {
            agentDocumentRepo: deps.agentDocumentRepo,
            changeLogRepo: deps.changeLogRepo,
            eventBus: deps.eventBus,
            idGen: deps.idGen,
            tsGen: deps.tsGen,
          },
          { documentType: documentType as import('@/types').AgentDocumentType, patch },
          deps.idGen(),
        );
        return { newVersion: result.newVersion ?? 1 };
      },
    }));

    toolRegistry.register(createMemoryWriteHandler({
      agentId: deps.agentId,
      sessionId,
      embeddingProvider,
      memoryRepo: deps.memoryRepo,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    }));

    const skillStorageFns = createInMemorySkillStorage();
    const skillOAuthTokenStore = createInMemoryOAuthTokenStore();
    const skillOAuthFlowInitiator = createPendingOAuthFlowInitiator();
    const skillWasmCache = createInMemoryWasmCache();

    toolRegistry.register(createSkillExecuteHandler({
      execute: async (skillId, args) => {
        const skill = skillRegistry.resolve(skillId);
        if (!skill) throw new Error(`Skill not found: ${skillId}`);
        const resolvedSkillId = skill.instance.id;
        const execResult = await executeSkillModule(
          {
            toolRegistry,
            eventBus: deps.eventBus,
            llmProvider,
            idGen: deps.idGen,
            tsGen: deps.tsGen,
            resolveBindingFn: async (_bindingName: string) => {
              throw new Error(
                `Vault binding resolution requires credential binding configuration. ` +
                `Binding "${_bindingName}" cannot be resolved without a configured credential binding repository.`,
              );
            },
            storageFns: skillStorageFns,
            oauthTokenStore: skillOAuthTokenStore,
            oauthFlowInitiator: skillOAuthFlowInitiator,
            wasmModuleCache: skillWasmCache,
            wasmFetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
            fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
          },
          {
            skillId: resolvedSkillId,
            executionId: deps.idGen(),
            runId: deps.idGen(),
            args,
            timeout: skill.version.manifest.sandbox?.maxExecutionMs ?? 30_000,
          },
          {
            manifest: skill.version.manifest,
            moduleSource: skill.version.moduleSource,
            compiledModule: skill.version.compiledModule,
            skillName: skill.definition.slug,
          },
        );
        return {
          result: execResult.result,
          error: execResult.error ?? null,
          duration: execResult.totalDuration,
          hasViews: false,
          slug: skill.definition.slug,
          workspaceId: null,
        };
      },
    }));

    toolRegistry.register(createMarketplaceSearchHandler({
      search: async (query, filters) => {
        const result = await marketplaceHandler.handleMarketplaceSearch(query, filters);
        return { resultCount: result.resultCount, results: result.results, sourcesSummary: result.sourcesSummary };
      },
    }));

    toolRegistry.register(createSkillInstallHandler({
      install: async (sourceRepositoryId, skillSlug) => {
        const result = await marketplaceHandler.handleSkillInstall(sourceRepositoryId, skillSlug);
        return {
          skillId: result.skillId as UUIDv7,
          version: result.version,
          sourceRepositoryId: result.sourceRepositoryId,
          sourceRepositoryUrl: result.sourceRepositoryUrl,
          slug: result.slug,
          name: result.name,
          hasViews: result.hasViews,
          workspaceSupport: result.workspaceSupport,
          executionMode: result.executionMode,
        };
      },
    }));

    const skillGenDeps = {
      llmProvider,
      packageRepo: deps.packageRepo,
      skillRegistry,
      toolRegistry,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    };

    toolRegistry.register(createSkillGenerateLocalHandler({
      generate: async (description, constraints) => {
        deps.eventBus.emit({
          eventId: deps.idGen(),
          runId: deps.idGen(),
          timestamp: deps.tsGen(),
          type: 'skill.generate.started',
          payload: { description, fallbackAfterSearch: false },
        });
        const result = await generateSkill(skillGenDeps, description, constraints);
        if (result.status === 'success') {
          deps.eventBus.emit({
            eventId: deps.idGen(),
            runId: deps.idGen(),
            timestamp: deps.tsGen(),
            type: 'skill.generate.completed',
            payload: { skillId: result.skillId, skillName: result.skillName },
          });
        }
        return result;
      },
      generateWithContext: async (partialContext, userProvidedOAuth) => {
        const result = await generateSkillWithContext(skillGenDeps, partialContext, userProvidedOAuth);
        if (result.status === 'success') {
          deps.eventBus.emit({
            eventId: deps.idGen(),
            runId: deps.idGen(),
            timestamp: deps.tsGen(),
            type: 'skill.generate.completed',
            payload: { skillId: result.skillId, skillName: result.skillName },
          });
        }
        return result;
      },
    }));

    toolRegistry.register(createSkillUpdateLocalHandler({
      update: async (skillId, changes) => {
        return updateSkillWithLlm(
          {
            llmProvider,
            packageRepo: deps.packageRepo,
            skillRegistry,
            toolRegistry,
            idGen: deps.idGen,
            tsGen: deps.tsGen,
          },
          skillId,
          changes,
        );
      },
    }));

    toolRegistry.register(createRequestApprovalHandler({
      createRequest: async (action, reason, options) => {
        if (!deps.approvalRequestRepo || !deps.approvalDecisionRepo) {
          throw new Error('Approval repositories not configured');
        }
        const request = await createApprovalRequest(
          {
            approvalRequestRepo: deps.approvalRequestRepo,
            approvalDecisionRepo: deps.approvalDecisionRepo,
            eventBus: deps.eventBus,
            idGen: deps.idGen,
            tsGen: deps.tsGen,
          },
          deps.idGen(),
          sessionId,
          action,
          reason,
          options,
          null,
        );
        return { requestId: request.id, status: request.status };
      },
    }));

    toolRegistry.register(createConversationCompactHandler({
      compact: async () => {
        const config: CompactionConfig = {
          maxMessages: agentState.settings?.compactionThresholds.maxTurns ?? 40,
          preserveRecentCount: agentState.settings?.compactionThresholds.preserveRecentTurns ?? 12,
        };
        const result = await runCompaction(
          deps.messageRepo,
          deps.checkpointRepo,
          sessionId,
          config,
          createDefaultSchedulerSummarizer(),
          deps.idGen,
          deps.tsGen,
        );
        return {
          checkpointId: result.checkpointId ?? deps.idGen(),
          messagesCompacted: result.messagesProcessed,
        };
      },
    }));

    // Scheduler management tool
    if (deps.scheduledTaskRepo) {
      const scheduledTaskRepo = deps.scheduledTaskRepo;
      toolRegistry.register(createSchedulerManageHandler({
        createTask: async (input) => {
          const task = buildScheduledTask(input, deps.idGen, deps.tsGen);
          await scheduledTaskRepo.put(task);
          return task.id;
        },
        updateTask: async (id, patch) => {
          const existing = await scheduledTaskRepo.get(id);
          if (!existing) throw new Error(`Task not found: ${id}`);
          const updated = { ...existing, ...patch, updatedAt: deps.tsGen() };
          if (patch.schedule) {
            updated.nextRunAt = computeNextRunAt(patch.schedule, deps.tsGen());
          }
          await scheduledTaskRepo.put(updated);
        },
        deleteTask: async (id) => { await scheduledTaskRepo.delete(id); },
        listTasks: async () => scheduledTaskRepo.getAll(),
        getTask: async (id) => scheduledTaskRepo.get(id),
      }));
    }

    // Update scheduled run to running
    const updatedRun: ScheduledRun = { ...run, status: 'running', startedAt: deps.tsGen() };
    await deps.scheduledRunRepo.put(updatedRun);

    try {
      const messages = await deps.messageRepo.getBySessionId(sessionId);
      const checkpoints = await deps.checkpointRepo.getBySessionId(sessionId);

      const toolSummaries = toolRegistry.summaries();
      const skillSummaries = skillRegistry.summaries();
      const memoryCount = await deps.memoryRepo.count();
      const isProviderConfigured = llmProvider.id !== 'local-fallback';
      const runtimeCapabilities = buildRuntimeCapabilitySnapshot({
        llmProvider,
        settings: agentState.settings,
        toolSummaries,
        skillSummaries,
        memoryCount,
        hasApiKey: isProviderConfigured,
        vaultHasSecrets: isProviderConfigured,
        onboardingStage: resolveOnboardingStage(agentState.bootstrapDefinition),
        locale: agentState.settings?.preferredLanguage ?? 'en',
        pendingApprovalCount: 0,
        wakeLockAvailable: false,
      });

      const runResult = await executeRun(
        {
          runRepo: deps.runRepo,
          runStepRepo: deps.runStepRepo,
          messageRepo: deps.messageRepo,
          checkpointRepo: deps.checkpointRepo,
          memoryRepo: deps.memoryRepo,
          llmProvider,
          embeddingProvider,
          eventBus: deps.eventBus,
          toolRegistry,
          agentState,
          agentId: deps.agentId,
          approvalRequestRepo: deps.approvalRequestRepo,
          approvalDecisionRepo: deps.approvalDecisionRepo,
          runtimeCapabilities,
          compactionConfig: {
            maxMessages: agentState.settings?.compactionThresholds.maxTurns ?? 40,
            preserveRecentCount: agentState.settings?.compactionThresholds.preserveRecentTurns ?? 12,
          },
          summarizer: createDefaultSchedulerSummarizer(),
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        },
        sessionId,
        'scheduler',
        task.description,
        messages,
        checkpoints,
        [],
      );

      // Update scheduled run based on result
      const finalStatus = runResult.run.status === 'completed' ? 'completed' : 'failed';
      const completedRun: ScheduledRun = {
        ...updatedRun,
        status: finalStatus,
        completedAt: deps.tsGen(),
        error: runResult.run.error,
      };
      await deps.scheduledRunRepo.put(completedRun);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      const failedRun: ScheduledRun = {
        ...updatedRun,
        status: 'failed',
        completedAt: deps.tsGen(),
        error: errorMsg,
      };
      await deps.scheduledRunRepo.put(failedRun);
    }
  };
}

function registerDefaultTools(
  toolRegistry: ReturnType<typeof createToolRegistry>,
  deps: SchedulerRuntimeRunnerDeps,
): void {
  toolRegistry.register(createLocalDatetimeHandler());
  toolRegistry.register(
    createLocalStorageInspectorHandler({
      async getSessionCount() {
        return deps.sessionRepo.count();
      },
      async getRecentSessionTitles(limit: number) {
        const sessions = await deps.sessionRepo.listByLastMessageAt('active');
        return sessions.slice(0, limit).map((session) => session.title ?? 'New conversation');
      },
      async getMemoryCount() {
        return deps.memoryRepo.count();
      },
      async getMemoryCategoryCounts() {
        const entries = await deps.memoryRepo.getAll();
        return entries.reduce<Record<string, number>>((acc, entry) => {
          acc[entry.category] = (acc[entry.category] ?? 0) + 1;
          return acc;
        }, {});
      },
      async getSettingsSummary() {
        const bundle = await loadAgentStateBundle(deps.agentDocumentRepo);
        return {
          defaultProvider: bundle.settings?.defaultProvider ?? 'local',
          model: bundle.settings?.model ?? 'local-fallback',
          temperature: bundle.settings?.temperature ?? 0,
          maxTokens: bundle.settings?.maxTokens ?? 0,
        };
      },
    }),
  );
}

function createDefaultSchedulerSummarizer(): Summarizer {
  return async (messages: ConversationMessage[]) => {
    const summary = messages
      .map((message) =>
        message.contentBlocks
          .filter((block) => block.type === 'text')
          .map((block) => (block as { text: string }).text)
          .join(' ')
          .trim(),
      )
      .filter(Boolean)
      .join(' ')
      .slice(0, 600);

    return {
      turnRangeStart: 0,
      turnRangeEnd: Math.max(messages.length - 1, 0),
      summary: summary || 'Scheduled task summary',
      goals: [],
      unresolvedItems: [],
      learnedPreferences: [],
      referencedTools: [],
      referencedSkills: [],
      extractedMemoryCandidates: [],
    };
  };
}

async function registerInstalledSkills(
  skillRegistry: ReturnType<typeof createSkillRegistry>,
  definitionRepo: SkillDefinitionRepository,
  versionRepo: SkillVersionRepository,
  instanceRepo: SkillInstanceRepository,
): Promise<void> {
  const definitions = await definitionRepo.getAll();
  for (const def of definitions) {
    if (def.lifecycleStatus === 'archived') continue;
    try {
      const instances = await instanceRepo.getByDefinitionId(def.id);
      const defaultInst = def.defaultInstanceId
          ? instances.find((i) => i.id === def.defaultInstanceId && i.status === 'ready')
          : undefined;
        const candidate = defaultInst ?? instances.find((i) => i.status === 'ready');
        if (!candidate) continue;

        const version = await versionRepo.get(candidate.selectedVersionId);
        if (!version) continue;

        skillRegistry.register(def, version, candidate);
      } catch {
        continue;
      }
    }
}
