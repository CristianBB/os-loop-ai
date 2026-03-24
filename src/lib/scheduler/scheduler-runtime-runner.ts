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
  SkillDraftRepository,
  InstalledSkillRepository,
  SkillUpdateRecordRepository,
  MarketplaceCachedMetaRepository,
  RepositorySourceRepository,
  ScheduledRunRepository,
  SecretRecordRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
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
} from '@/lib/tools';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import { createMarketplaceHandler } from '@/lib/marketplace/marketplace-decision-handler';
import type { EmbeddingProvider } from '@/types';
import { resolveLlmProvider } from '@/lib/runtime/resolve-llm-provider';
import { buildRuntimeCapabilitySnapshot, resolveOnboardingStage } from '@/lib/runtime/runtime-capability-snapshot';
import { applySelfModification } from '@/lib/runtime/self-modification-service';
import type { AgentChangeLogRepository } from '@/lib/db/repositories/interfaces';
import { createSessionForScheduledTask } from './scheduler-session-service';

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
  draftRepo: SkillDraftRepository;
  installedSkillRepo: InstalledSkillRepository;
  updateRecordRepo: SkillUpdateRecordRepository;
  cachedMetaRepo: MarketplaceCachedMetaRepository;
  repositorySourceRepo?: RepositorySourceRepository;
  repositoryAdapter?: MarketplaceRepositoryAdapter;
  scheduledRunRepo: ScheduledRunRepository;
  embeddingProvider: EmbeddingProvider;
  approvalRequestRepo?: ApprovalRequestRepository;
  approvalDecisionRepo?: ApprovalDecisionRepository;
  changeLogRepo: AgentChangeLogRepository;
  secretRepo: SecretRecordRepository;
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

    await registerInstalledSkills(skillRegistry, deps.packageRepo);

    const marketplaceHandler = createMarketplaceHandler({
      marketplaceServiceDeps: {
        repositoryAdapter: deps.repositoryAdapter ?? createNoopRepositoryAdapter(),
        repositorySourceRepo: deps.repositorySourceRepo ?? createNoopSchedulerRepoSourceRepo(),
        installedSkillRepo: deps.installedSkillRepo,
        updateRecordRepo: deps.updateRecordRepo,
        cachedMetaRepo: deps.cachedMetaRepo,
        packageRepo: deps.packageRepo,
        draftRepo: deps.draftRepo,
        skillRegistry,
        toolRegistry,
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

    toolRegistry.register(createSkillExecuteHandler({
      execute: async (skillId, args) => {
        const skill = skillRegistry.resolve(skillId);
        if (!skill) throw new Error(`Skill not found: ${skillId}`);
        return { result: { skillName: skill.package.name, args }, error: null, duration: 0 };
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
        return { skillId: result.skillId as UUIDv7, version: result.version, sourceRepositoryId: result.sourceRepositoryId, sourceRepositoryUrl: result.sourceRepositoryUrl };
      },
    }));

    toolRegistry.register(createSkillGenerateLocalHandler({
      generate: async (_description, _constraints) => {
        return { skillId: deps.idGen(), skillName: 'Generated skill' };
      },
    }));

    toolRegistry.register(createSkillUpdateLocalHandler({
      update: async (skillId, _changes) => {
        return { skillId, newVersion: '1.0.1' };
      },
    }));

    toolRegistry.register(createRequestApprovalHandler({
      createRequest: async (action, reason, options) => {
        return { requestId: deps.idGen(), status: 'pending' };
      },
    }));

    toolRegistry.register(createConversationCompactHandler({
      compact: async () => {
        return { checkpointId: deps.idGen(), messagesCompacted: 0 };
      },
    }));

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
          summarizer: async (msgs) => {
            const summary = msgs
              .map((msg) =>
                msg.contentBlocks
                  .filter((block) => block.type === 'text')
                  .map((block) => block.text)
                  .join(' ')
                  .trim(),
              )
              .filter(Boolean)
              .join(' ')
              .slice(0, 600);
            return {
              turnRangeStart: 0,
              turnRangeEnd: Math.max(msgs.length - 1, 0),
              summary: summary || 'Scheduled task summary',
              goals: [],
              unresolvedItems: [],
              learnedPreferences: [],
              referencedTools: [],
              referencedSkills: [],
              extractedMemoryCandidates: [],
            };
          },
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

async function registerInstalledSkills(
  skillRegistry: ReturnType<typeof createSkillRegistry>,
  packageRepo: SkillPackageRepository,
): Promise<void> {
  const packages = await packageRepo.getAll();
  for (const pkg of packages) {
    try {
      skillRegistry.register(pkg);
    } catch {
      continue;
    }
  }
}
