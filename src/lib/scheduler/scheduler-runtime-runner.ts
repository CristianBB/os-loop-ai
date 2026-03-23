import type {
  UUIDv7,
  IsoDateString,
  ScheduledTask,
  ScheduledRun,
  AgentDecision,
  PlannerContext,
  LlmTextChunk,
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
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { loadAgentStateBundle } from '@/lib/agent/services/agent-state-bundle';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import {
  createLocalDatetimeHandler,
  createLocalStorageInspectorHandler,
} from '@/lib/tools';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import { createMarketplaceDecisionHandler } from '@/lib/marketplace/marketplace-decision-handler';
import { BrowserTransformersEmbeddingProvider } from '@/lib/memory/browser-transformers-embedding-provider';
import type { DecisionHandler } from '@/lib/runtime/agent-runtime-engine';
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
  const embeddingProvider = new BrowserTransformersEmbeddingProvider();

  return async (task: ScheduledTask, run: ScheduledRun): Promise<void> => {
    // Create or reuse a dedicated session for this scheduled task
    const sessionId = await createSessionForScheduledTask(
      deps.sessionRepo,
      task,
      deps.idGen,
      deps.tsGen,
    );

    const agentState = await loadAgentStateBundle(deps.agentDocumentRepo);
    const llmProvider = new SchedulerFallbackProvider();
    const toolRegistry = createToolRegistry();
    const skillRegistry = createSkillRegistry();

    registerDefaultTools(toolRegistry, deps);
    await registerInstalledSkills(skillRegistry, deps.packageRepo);

    const marketplaceDecisionHandler = createMarketplaceDecisionHandler({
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

    const decisionHandler: DecisionHandler = {
      async handleTool(decision) {
        const registration = toolRegistry.resolve(decision.toolId);
        const started = performance.now();
        if (!registration) {
          return {
            type: 'tool',
            toolId: decision.toolId,
            result: null,
            error: `Tool not found: ${decision.toolId}`,
            duration: 0,
          };
        }
        const result = await registration.handler.execute(decision.args, {
          runId: deps.idGen(),
          executionId: deps.idGen(),
          policySet: agentState.policySet,
        });
        return {
          type: 'tool' as const,
          toolId: decision.toolId,
          result,
          error: null,
          duration: performance.now() - started,
        };
      },

      async handleSkill(decision) {
        const skill = skillRegistry.resolve(decision.skillId);
        if (!skill) {
          return {
            type: 'skill' as const,
            skillId: decision.skillId,
            result: null,
            error: `Skill not found: ${decision.skillId}`,
            duration: 0,
          };
        }
        return {
          type: 'skill' as const,
          skillId: decision.skillId,
          result: { skillName: skill.package.name, args: decision.args },
          error: null,
          duration: 0,
        };
      },

      async handleMarketplaceSearch(decision) {
        return marketplaceDecisionHandler.handleMarketplaceSearch(decision);
      },

      async handleSkillInstall(decision) {
        return marketplaceDecisionHandler.handleSkillInstall(decision);
      },

      async handleSkillGenerateLocal() {
        return { type: 'skill_generate_local', skillId: deps.idGen(), skillName: 'Generated skill' };
      },

      async handleSkillUpdateLocal(decision) {
        return { type: 'skill_update_local', skillId: decision.skillId, newVersion: '1.0.1' };
      },

      async handleSelfModifyDocument(decision) {
        return { type: 'self_modify_document', documentType: decision.documentType, newVersion: 1 };
      },
    };

    // Update scheduled run to running
    const updatedRun: ScheduledRun = { ...run, status: 'running', startedAt: deps.tsGen() };
    await deps.scheduledRunRepo.put(updatedRun);

    try {
      const messages = await deps.messageRepo.getBySessionId(sessionId);
      const checkpoints = await deps.checkpointRepo.getBySessionId(sessionId);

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
          decisionHandler,
          agentState,
          agentId: deps.agentId,
          toolSummaries: toolRegistry.summaries(),
          skillSummaries: skillRegistry.summaries(),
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

class SchedulerFallbackProvider {
  readonly id = 'scheduler-fallback';
  readonly name = 'Scheduler fallback';
  readonly capabilities = {
    streaming: true,
    functionCalling: false,
    vision: false,
    maxContextTokens: 8192,
  };

  async *generateStream(context: PlannerContext): AsyncGenerator<LlmTextChunk> {
    yield { content: `Scheduled task: ${context.activeObjective}`, done: true };
  }

  async generateDecisions(context: PlannerContext): Promise<AgentDecision[]> {
    return [
      { type: 'respond', content: `Executed scheduled task: ${context.activeObjective}` },
      { type: 'finalize_run' },
    ];
  }
}
