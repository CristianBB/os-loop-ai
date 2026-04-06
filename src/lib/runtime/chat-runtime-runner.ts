import type { UUIDv7, IsoDateString } from '@/types';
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
  SecretRecordRepository,
  CredentialBindingRepository,
  OAuthTokenRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
  RunCheckpointRepository,
  SkillDefinitionRepository,
  SkillVersionRepository,
  SkillInstanceRepository,
  SecretBindingRepository,
  ScheduledTaskRepository,
  SkillWorkspaceRepository,
  SkillWorkspaceArtifactRepository,
  SkillWorkspaceApprovalRefRepository,
} from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { getSessionWithDetails } from '@/lib/conversations/session-service';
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
  createSkillListInstalledHandler,
  createAgentReadDocumentHandler,
  createMemorySearchHandler,
  createMarketplaceGetDetailsHandler,
  createSkillUninstallHandler,
  createSkillSearchInstalledHandler,
  createFilesystemOpenFileHandler,
  createFilesystemOpenDirectoryHandler,
  createFilesystemReadFileHandler,
  createFilesystemWriteFileHandler,
  createSchedulerManageHandler,
  createWorkspaceManageHandler,
} from '@/lib/tools';
import { createDeviceRequestWakeLockHandler } from '@/lib/tools/handlers/runtime/device-request-wake-lock';
import { createDeviceReleaseWakeLockHandler } from '@/lib/tools/handlers/runtime/device-release-wake-lock';
import { createMcpRequestAddServerHandler } from '@/lib/tools/handlers/runtime/mcp-request-add-server';
import { createMcpInspectServerCapabilitiesHandler } from '@/lib/tools/handlers/runtime/mcp-inspect-server-capabilities';
import { createFilesystemListGrantedHandlesHandler } from '@/lib/tools/handlers/runtime/filesystem-list-granted-handles';
import { createFilesystemRequestRelinkHandleHandler } from '@/lib/tools/handlers/runtime/filesystem-request-relink-handle';
import { createRuntimeGetCapabilityOverviewHandler } from '@/lib/tools/handlers/runtime/runtime-get-capability-overview';
import { createRuntimeGetWakeLockStatusHandler } from '@/lib/tools/handlers/runtime/runtime-get-wake-lock-status';
import { createMcpServerListExposedHandler } from '@/lib/tools/handlers/runtime/mcp-server-list-exposed';
import type { McpServerExposureConfigRepository } from '@/lib/db/repositories/interfaces';
import { searchInstalledSkills } from '@/lib/skills/skill-search-service';
import { SkillWorkspaceService } from '@/lib/skill-workspace/skill-workspace-service';
import { executeRun, executeRunFromCheckpoint } from '@/lib/runtime/agent-runtime-engine';
import { createUnifiedPolicyEngine } from '@/lib/policy';
import type { MarketplaceRepositoryAdapter } from '@/lib/marketplace/marketplace-repository-adapter';
import { createNoopRepositoryAdapter } from '@/lib/marketplace/noop-repository-adapter';
import { createMarketplaceHandler } from '@/lib/marketplace/marketplace-handler';
import type { SkillPlatformDeps } from '@/lib/skills/skill-platform-service';
import type { EmbeddingProvider, MemoryCategory, ConversationMessage, ConversationCheckpointSummary } from '@/types';
import type { VectorSearchClient } from '@/lib/memory/memory-search-service';
import { searchMemories } from '@/lib/memory/memory-search-service';
import { cosineSimilarity } from '@/lib/memory/vector-math';
import { resolveLlmProvider } from '@/lib/runtime/resolve-llm-provider';
import { buildRuntimeCapabilitySnapshot, resolveOnboardingStage } from '@/lib/runtime/runtime-capability-snapshot';
import { applySelfModification } from '@/lib/runtime/self-modification-service';
import type { AgentChangeLogRepository } from '@/lib/db/repositories/interfaces';
import { executeSkillModule } from '@/lib/skills/skill-module-executor';
import { routeSkillExecution, type ExecutionModeRouterDeps } from '@/lib/skills/execution-mode-router';
import { generateSkill, generateSkillWithContext } from '@/lib/skills/skill-generation-service';
import { updateSkillWithLlm, updateSkillWithLlmV2 } from '@/lib/skills/skill-update-service';
import {
  createInMemorySkillStorage,
  createPersistentOAuthTokenStore,
  createBrowserOAuthFlowInitiator,
  createInMemoryWasmCache,
} from '@/lib/skills/runtime-adapters';
import { resolveBinding, decryptSecret as decryptSecretFromVault } from '@/lib/vault/vault-management-service';
import { getGlobalExecutionSecretTracker } from '@/lib/secrets';
import { createApprovalRequest } from '@/lib/runtime/approval-workflow-service';
import { runCompaction } from '@/lib/conversations/compaction-service';
import type { CompactionConfig, Summarizer } from '@/lib/conversations/compaction-service';
import type { FilesystemHandleRepository } from '@/lib/db/repositories/interfaces';
import { createPermissionManager } from '@/lib/capabilities/filesystem/permission-manager';
import { createFileSystemCapabilityProvider } from '@/lib/capabilities/filesystem/filesystem-capability-provider';
import { createFilesystemRouter } from '@/lib/capabilities/filesystem/filesystem-router';
import { createInputElementProvider } from '@/lib/capabilities/filesystem/input-element-provider';
import { isFileSystemAccessSupported } from '@/lib/capabilities/filesystem/filesystem-api-detection';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { McpRegistry } from '@/lib/mcp/registry/mcp-registry';
import { registerMcpTools } from '@/lib/mcp/bridge/mcp-tool-registrar';
import { createMcpListToolsHandler } from '@/lib/tools/handlers/runtime/mcp-list-tools';
import { mcpToolName } from '@/lib/mcp/bridge/mcp-tool-manifest-converter';
import { createEnvironmentStateStore } from '@/lib/runtime/environment-state';
import { createRuntimeGetCapabilitySnapshotHandler } from '@/lib/tools/handlers/runtime/runtime-get-capability-snapshot';
import { createRuntimeAssessLongRunningRiskHandler } from '@/lib/tools/handlers/runtime/runtime-assess-long-running-risk';
import { createBridgeGetStatusHandler } from '@/lib/tools/handlers/runtime/bridge-get-status';
import { createBridgeGetCapabilitiesHandler } from '@/lib/tools/handlers/runtime/bridge-get-capabilities';
import { createBridgeGetDownloadLinkHandler } from '@/lib/tools/handlers/runtime/bridge-get-download-link';
import { createBridgeOpenAppHandler } from '@/lib/tools/handlers/runtime/bridge-open-app';
import { createBridgeGetRecommendationForTaskHandler } from '@/lib/tools/handlers/runtime/bridge-get-recommendation-for-task';
import { createSystemGetOsInfoHandler } from '@/lib/tools/handlers/runtime/system-get-os-info';
import { createSystemListToolsHandler } from '@/lib/tools/handlers/runtime/system-list-tools';
import { createSystemLocateToolsHandler } from '@/lib/tools/handlers/runtime/system-locate-tools';
import { createSystemInstallToolHandler } from '@/lib/tools/handlers/runtime/system-install-tool';
import { createSystemExecuteCommandHandler } from '@/lib/tools/handlers/runtime/system-execute-command';
import { createSystemListCommandRunsHandler } from '@/lib/tools/handlers/runtime/system-list-command-runs';
import { createSystemGetCommandRunHandler } from '@/lib/tools/handlers/runtime/system-get-command-run';
import { createSystemTerminateCommandRunHandler } from '@/lib/tools/handlers/runtime/system-terminate-command-run';
import { createSystemListInstallRecipesHandler } from '@/lib/tools/handlers/runtime/system-list-install-recipes';
import { createSystemResolveInstallRecipeHandler } from '@/lib/tools/handlers/runtime/system-resolve-install-recipe';
import { createRunManageHandler } from '@/lib/tools/handlers/runtime/run-manage';
import { createUserInputManageHandler } from '@/lib/tools/handlers/runtime/user-input-manage';
import { createBridgeJobManageHandler } from '@/lib/tools/handlers/runtime/bridge-job-manage';
import { createWorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import { isActiveStatus } from '@/lib/workspace-run/workspace-run-state-machine';
import {
  createScheduledTask as buildScheduledTask,
  computeNextRunAt,
} from '@/lib/scheduler/core/scheduler-service';

export interface ChatRuntimeRunInput {
  sessionId: UUIDv7;
  userMessage: string;
  abortSignal?: AbortSignal;
  retriedFromRunId?: UUIDv7;
  activeWorkspaceId?: UUIDv7;
}

export interface ChatRuntimeResumeInput {
  sessionId: UUIDv7;
  interruptedRunId: UUIDv7;
  checkpointId: UUIDv7;
  abortSignal?: AbortSignal;
  trigger?: import('@/types').RunTrigger;
  bypassApprovalToolCallIds?: Set<string>;
  deniedToolCallIds?: Set<string>;
}

export interface ChatRuntimeRunner {
  run(input: ChatRuntimeRunInput): Promise<void>;
  resumeFromCheckpoint(input: ChatRuntimeResumeInput): Promise<void>;
}

export interface ChatRuntimeRunnerDeps {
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
  embeddingProvider: EmbeddingProvider;
  approvalRequestRepo?: ApprovalRequestRepository;
  approvalDecisionRepo?: ApprovalDecisionRepository;
  changeLogRepo: AgentChangeLogRepository;
  secretRepo: SecretRecordRepository;
  bindingRepo: CredentialBindingRepository;
  oauthTokenRepo: OAuthTokenRepository;
  vectorSearchClient?: VectorSearchClient;
  runCheckpointRepo?: RunCheckpointRepository;
  definitionRepo?: SkillDefinitionRepository;
  versionRepo?: SkillVersionRepository;
  instanceRepo?: SkillInstanceRepository;
  secretBindingRepo?: SecretBindingRepository;
  filesystemHandleRepo?: FilesystemHandleRepository;
  wakeLockManager?: import('@/lib/capabilities/wake-lock/wake-lock-manager').WakeLockManager;
  mcpConnectionManager?: McpConnectionManager;
  mcpRegistry?: McpRegistry;
  scheduledTaskRepo?: ScheduledTaskRepository;
  skillWorkspaceRepo?: SkillWorkspaceRepository;
  skillWorkspaceArtifactRepo?: SkillWorkspaceArtifactRepository;
  skillWorkspaceApprovalRefRepo?: SkillWorkspaceApprovalRefRepository;
  exposureConfigRepo?: McpServerExposureConfigRepository;
  workspaceRunRepo?: import('@/lib/db/repositories/interfaces').WorkspaceRunRepository;
  userInputRequestRepo?: import('@/lib/db/repositories/interfaces').UserInputRequestRepository;
  bridgeJobRefRepo?: import('@/lib/db/repositories/interfaces').BridgeJobRefRepository;
  workspaceRunCheckpointRepo?: import('@/lib/db/repositories/interfaces').WorkspaceRunCheckpointRepository;
  workspaceRunEventRepo?: import('@/lib/db/repositories/interfaces').WorkspaceRunEventRepository;
  bridgeStore?: import('@/stores/bridge-store').BridgeStore;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

function createNoopRepositorySourceRepo(): RepositorySourceRepository {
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

function buildPlatformDepsFromBridgeStore(bridgeStore?: import('@/stores/bridge-store').BridgeStore): SkillPlatformDeps | undefined {
  if (!bridgeStore) return undefined;
  return {
    getBridgeActivationState: () => bridgeStore.getState().activationState,
    getBridgePlatform: () => bridgeStore.getState().bridgeHealth?.os.platform ?? null,
    getBrowserPlatform: () => null,
    getBridgeCapabilities: () => bridgeStore.getState().capabilities,
  };
}

export function createChatRuntimeRunner(deps: ChatRuntimeRunnerDeps): ChatRuntimeRunner {
  const { embeddingProvider } = deps;

  return {
    async run(input: ChatRuntimeRunInput): Promise<void> {
      const details = await getSessionWithDetails(
        deps.sessionRepo,
        deps.messageRepo,
        deps.checkpointRepo,
        input.sessionId,
      );
      if (!details) {
        throw new Error(`Session not found: ${input.sessionId}`);
      }

      const agentState = await loadAgentStateBundle(deps.agentDocumentRepo);
      const llmProvider = await resolveLlmProvider(agentState.settings, deps.secretRepo);
      const toolRegistry = createToolRegistry();
      const skillRegistry = createSkillRegistry();

      await registerInstalledSkills(skillRegistry, deps.definitionRepo, deps.versionRepo, deps.instanceRepo);

      const platformDeps = buildPlatformDepsFromBridgeStore(deps.bridgeStore);

      const marketplaceHandler = createMarketplaceHandler({
        marketplaceServiceDeps: {
          repositoryAdapter: deps.repositoryAdapter ?? createNoopRepositoryAdapter(),
          repositorySourceRepo: deps.repositorySourceRepo ?? createNoopRepositorySourceRepo(),
          installedSkillRepo: deps.installedSkillRepo,
          updateRecordRepo: deps.updateRecordRepo,
          cachedMetaRepo: deps.cachedMetaRepo,
          packageRepo: deps.packageRepo,
          skillRegistry,
          toolRegistry,
          embeddingProvider: deps.embeddingProvider,
          embeddingCacheRepo: deps.embeddingCacheRepo,
          platformDeps,
          definitionRepo: deps.definitionRepo,
          versionRepo: deps.versionRepo,
          instanceRepo: deps.instanceRepo,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        },
      });

      // Register built-in tools
      registerDefaultTools(toolRegistry, deps);

      // Register MCP tools from connected servers
      if (deps.mcpConnectionManager) {
        registerMcpTools(toolRegistry, deps.mcpConnectionManager, {
          eventBus: deps.eventBus,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        });
        const mcpCM = deps.mcpConnectionManager;
        toolRegistry.register(createMcpListToolsHandler({
          listConnectedServers: () => {
            const caps = mcpCM.getAllConnectedCapabilities();
            return [...caps.entries()].map(([id, { serverName }]) => ({
              serverId: id,
              name: serverName,
              status: mcpCM.getStatus(id),
            }));
          },
          listToolsForServer: (serverId) => {
            const caps = mcpCM.getCapabilities(serverId as UUIDv7);
            if (!caps) return [];
            const entry = mcpCM.getAllConnectedCapabilities().get(serverId as UUIDv7);
            const serverName = entry?.serverName ?? serverId;
            return caps.tools.map(t => ({
              name: t.name,
              description: t.description,
              registeredAs: mcpToolName(serverName, t.name),
            }));
          },
        }));
      }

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
        sessionId: input.sessionId,
        embeddingProvider,
        memoryRepo: deps.memoryRepo,
        idGen: deps.idGen,
        tsGen: deps.tsGen,
      }));

      const skillStorageFns = createInMemorySkillStorage();
      const skillWasmCache = createInMemoryWasmCache();

      // Build workspace service for skill execution (if repos available)
      const skillExecWorkspaceService = (deps.skillWorkspaceRepo && deps.skillWorkspaceArtifactRepo && deps.skillWorkspaceApprovalRefRepo)
        ? new SkillWorkspaceService(deps.skillWorkspaceRepo, deps.skillWorkspaceArtifactRepo, deps.skillWorkspaceApprovalRefRepo)
        : undefined;

      // Build lifecycle service for flow/agentic skill execution (hoisted so skill_execute can use it)
      const skillExecLifecycleService = (deps.workspaceRunRepo && deps.userInputRequestRepo && deps.bridgeJobRefRepo
          && deps.workspaceRunCheckpointRepo && deps.workspaceRunEventRepo)
        ? createWorkspaceRunLifecycleService({
            runRepo: deps.workspaceRunRepo,
            checkpointRepo: deps.workspaceRunCheckpointRepo,
            eventRepo: deps.workspaceRunEventRepo,
            inputRepo: deps.userInputRequestRepo,
            bridgeJobRepo: deps.bridgeJobRefRepo,
            generateId: deps.idGen,
            now: deps.tsGen,
          })
        : undefined;

      toolRegistry.register(createSkillExecuteHandler({
        execute: async (skillId, args, workspaceId?) => {
          console.info(`[skill_execute] Called with:`, { skillId, args, workspaceId });
          const skill = skillRegistry.resolve(skillId);
          if (!skill) throw new Error(`Skill not found: ${skillId}. Use the skill instance UUID, not a slug or name.`);
          const resolvedSkillId = skill.instance.id;
          console.info(`[skill_execute] Resolved skill:`, {
            slug: skill.definition.slug,
            executionMode: skill.version.manifest.executionMode,
            agenticEnabled: skill.version.manifest.agenticConfig?.enabled,
            hasWorkspaceService: !!skillExecWorkspaceService,
            hasLifecycleService: !!skillExecLifecycleService,
          });

          const skillResolveBindingFn = async (bindingName: string) =>
            resolveBinding(
              'skill', resolvedSkillId, bindingName,
              deps.bindingRepo, deps.secretRepo,
              { targetType: 'skill', targetId: resolvedSkillId },
              deps.tsGen,
            );

          const skillOAuthTokenStore = createPersistentOAuthTokenStore(
            deps.oauthTokenRepo, resolvedSkillId, deps.tsGen,
          );

          const skillOAuthFlowInitiator = createBrowserOAuthFlowInitiator({
            resolveBindingFn: skillResolveBindingFn,
            fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
          });

          // Resolve bridge client at execution time (bridge may connect after registration)
          const resolvedBridgeClient = deps.bridgeStore?.getState().getHttpClient?.() ?? undefined;

          const routerDeps: ExecutionModeRouterDeps = {
            toolRegistry,
            eventBus: deps.eventBus,
            llmProvider,
            idGen: deps.idGen,
            tsGen: deps.tsGen,
            resolveBindingFn: skillResolveBindingFn,
            storageFns: skillStorageFns,
            oauthTokenStore: skillOAuthTokenStore,
            oauthFlowInitiator: skillOAuthFlowInitiator,
            wasmModuleCache: skillWasmCache,
            wasmFetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
            fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
            workspaceService: skillExecWorkspaceService,
            workspaceId: workspaceId as UUIDv7 | undefined,
            bridgeClient: resolvedBridgeClient,
            lifecycleService: skillExecLifecycleService,
          };

          const execResult = await routeSkillExecution(
            routerDeps,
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
          console.info(`[skill_execute] Execution result:`, {
            status: execResult.status,
            error: execResult.error,
            duration: execResult.totalDuration,
            llmCalls: execResult.llmCallCount,
            toolCalls: execResult.toolCallCount,
          });
          return {
            result: execResult.result,
            error: execResult.error ?? null,
            duration: execResult.totalDuration,
            hasViews: (skill.version.manifest.views?.length ?? 0) > 0 && skill.version.uiModuleSource != null,
            slug: skill.definition.slug,
            skillId: skill.definition.id,
            workspaceId: workspaceId ?? (execResult.result as Record<string, unknown> | null)?.workspaceId as string | null ?? null,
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

      async function emitSetupRequiredIfNeeded(skillId: UUIDv7, skillName: string): Promise<Array<{ name: string; scope: string; description: string; required: boolean }>> {
        const pkg = await deps.packageRepo.get(skillId);
        const bindings = pkg?.manifest?.requiredBindings;
        if (bindings && bindings.length > 0) {
          const mapped = bindings.map((b) => ({
            name: b.name,
            scope: b.scope,
            description: b.description,
            required: b.required,
          }));
          const oauthProviders = (pkg?.manifest?.oauth ?? []).map((o) => ({
            providerId: o.providerId,
            displayName: o.displayName,
            grantType: o.grantType,
            authorizationUrl: o.authorizationUrl,
            tokenUrl: o.tokenUrl,
            scopes: o.scopes,
            pkceRequired: o.pkceRequired,
            clientIdBinding: o.clientIdBinding,
            clientSecretBinding: o.clientSecretBinding,
            redirectPath: o.redirectPath,
          }));
          deps.eventBus.emit({
            eventId: deps.idGen(),
            runId: deps.idGen(),
            timestamp: deps.tsGen(),
            type: 'skill.setup.required',
            payload: {
              skillId,
              skillName,
              requiredBindings: mapped,
              oauthProviders: oauthProviders.length > 0 ? oauthProviders : undefined,
            },
          });
          return mapped;
        }
        return [];
      }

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
            const requiredBindings = await emitSetupRequiredIfNeeded(result.skillId as UUIDv7, result.skillName);
            return { ...result, requiredBindings };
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
            const requiredBindings = await emitSetupRequiredIfNeeded(result.skillId as UUIDv7, result.skillName);
            return { ...result, requiredBindings };
          }
          return result;
        },
      }));

      toolRegistry.register(createSkillUpdateLocalHandler({
        update: async (skillId, changes) => {
          // Resolve the skill to find the definition ID
          const reg = skillRegistry.resolve(skillId);

          // Use V2 (versioning) when the new domain repos are available
          if (reg && deps.definitionRepo && deps.versionRepo && deps.instanceRepo && deps.secretBindingRepo) {
            const definitionId = reg.definition.id;
            const result = await updateSkillWithLlmV2(
              {
                llmProvider,
                definitionRepo: deps.definitionRepo,
                versionRepo: deps.versionRepo,
                instanceRepo: deps.instanceRepo,
                secretBindingRepo: deps.secretBindingRepo,
                skillRegistry,
                toolRegistry,
                idGen: deps.idGen,
                tsGen: deps.tsGen,
              },
              definitionId,
              changes,
            );

            // Auto-upgrade the default instance to the new version
            const updatedDef = await deps.definitionRepo.get(definitionId);
            if (updatedDef?.latestVersionId && updatedDef.defaultInstanceId) {
              const newVersion = await deps.versionRepo.get(updatedDef.latestVersionId);
              const instance = await deps.instanceRepo.get(updatedDef.defaultInstanceId);
              if (newVersion && instance) {
                await deps.instanceRepo.put({
                  ...instance,
                  selectedVersionId: newVersion.id,
                  updatedAt: deps.tsGen(),
                });
                // Re-register with new version
                try { skillRegistry.unregister(instance.id); } catch { /* may not be registered */ }
                skillRegistry.register(updatedDef, newVersion, { ...instance, selectedVersionId: newVersion.id });
              }
            }

            return result;
          }

          // Fallback to V1 (creates new package)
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
            input.sessionId,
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
            input.sessionId,
            config,
            createDefaultSummarizer(),
            deps.idGen,
            deps.tsGen,
          );
          return {
            checkpointId: result.checkpointId ?? deps.idGen(),
            messagesCompacted: result.messagesProcessed,
          };
        },
      }));

      // New capability tools
      toolRegistry.register(createSkillListInstalledHandler({
        listInstalled: async () => skillRegistry.summaries(),
      }));

      toolRegistry.register(createSkillSearchInstalledHandler({
        search: async (query, limit) => searchInstalledSkills(
          query,
          skillRegistry.summaries(),
          embeddingProvider,
          limit,
        ),
      }));

      toolRegistry.register(createAgentReadDocumentHandler({
        readDocument: async (documentType) => {
          const bundle = await loadAgentStateBundle(deps.agentDocumentRepo);
          const docMap: Record<string, Record<string, unknown> | null> = {
            agent_profile: bundle.profile as Record<string, unknown> | null,
            identity_definition: bundle.identity as Record<string, unknown> | null,
            soul_definition: bundle.soul as Record<string, unknown> | null,
            user_model: bundle.userModel as Record<string, unknown> | null,
            policy_set: bundle.policySet as Record<string, unknown> | null,
            agent_settings: bundle.settings as Record<string, unknown> | null,
          };
          return docMap[documentType] ?? null;
        },
      }));

      const inlineVectorClient: VectorSearchClient = {
        async search(query, candidates, limit) {
          const scored = candidates.map((c) => ({
            id: c.id,
            score: cosineSimilarity(query, c.vector),
          }));
          scored.sort((a, b) => b.score - a.score);
          return scored.slice(0, limit);
        },
      };
      const vectorClient = deps.vectorSearchClient ?? inlineVectorClient;

      toolRegistry.register(createMemorySearchHandler({
        search: async (query, options) => {
          const searchResult = await searchMemories(
            {
              text: query,
              embedding: null,
              limit: options.limit ?? 10,
              categories: (options.categories as MemoryCategory[] | undefined) ?? null,
              tags: options.tags ?? null,
              minConfidence: null,
              minImportance: null,
            },
            embeddingProvider,
            deps.memoryRepo,
            vectorClient,
          );
          return {
            results: searchResult.entries.map((e) => ({
              id: e.id,
              category: e.category,
              content: e.content,
              confidence: e.confidence,
              importance: e.importance,
              tags: e.tags,
              createdAt: e.createdAt,
            })),
            scores: searchResult.scores,
          };
        },
      }));

      toolRegistry.register(createMarketplaceGetDetailsHandler({
        getDetails: async (sourceRepositoryId, skillSlug) => {
          return await marketplaceHandler.handleGetDetails(sourceRepositoryId, skillSlug);
        },
      }));

      toolRegistry.register(createSkillUninstallHandler({
        uninstall: async (skillId) => {
          const pkg = await deps.packageRepo.get(skillId);
          if (!pkg) throw new Error(`Skill not found: ${skillId}`);
          skillRegistry.unregister(skillId);
          const installedRecord = await deps.installedSkillRepo.get(skillId);
          if (installedRecord) {
            await deps.installedSkillRepo.delete(skillId);
          }
          await deps.packageRepo.delete(skillId);
          return { skillId: pkg.id, name: pkg.name, status: 'uninstalled' };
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

      // Filesystem capability tools
      if (deps.filesystemHandleRepo) {
        const fsRunId = deps.idGen();
        const browserApiAvailable = isFileSystemAccessSupported();

        const browserProvider = browserApiAvailable
          ? createFileSystemCapabilityProvider({
              handleRepo: deps.filesystemHandleRepo,
              permissionManager: createPermissionManager({
                eventBus: deps.eventBus,
                idGen: deps.idGen,
                tsGen: deps.tsGen,
                runId: fsRunId,
              }),
              eventBus: deps.eventBus,
              idGen: deps.idGen,
              tsGen: deps.tsGen,
              runId: fsRunId,
              showOpenFilePicker: () => window.showOpenFilePicker(),
              showDirectoryPicker: () => window.showDirectoryPicker(),
            })
          : createInputElementProvider({
              eventBus: deps.eventBus,
              idGen: deps.idGen,
              tsGen: deps.tsGen,
              runId: fsRunId,
            });

        const fsProvider = createFilesystemRouter({
          browserProvider,
          bridgeClient: deps.bridgeStore?.getState().getHttpClient?.() ?? null,
          getBridgeAvailable: deps.bridgeStore
            ? () => deps.bridgeStore!.getState().sessionState === 'active'
            : () => false,
          getPreference: () =>
            agentState.settings?.bridgeCapabilityPreferences?.filesystem ?? 'auto',
          isBrowserApiAvailable: () => browserApiAvailable,
          eventBus: deps.eventBus,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
          runId: fsRunId,
        });

        const fsSkillId = deps.agentId;
        toolRegistry.register(createFilesystemOpenFileHandler({ provider: fsProvider, skillId: fsSkillId }));
        toolRegistry.register(createFilesystemOpenDirectoryHandler({ provider: fsProvider, skillId: fsSkillId }));
        toolRegistry.register(createFilesystemReadFileHandler({ provider: fsProvider, skillId: fsSkillId }));
        toolRegistry.register(createFilesystemWriteFileHandler({ provider: fsProvider, skillId: fsSkillId }));
      }

      // Create EnvironmentStateStore for reactive capability awareness
      const environmentState = await createEnvironmentStateStore({
        eventBus: deps.eventBus,
        mcpConnectionManager: deps.mcpConnectionManager,
        filesystemHandleRepo: deps.filesystemHandleRepo,
        scheduledTaskRepo: deps.scheduledTaskRepo,
        wakeLockManager: deps.wakeLockManager,
        getWakeLockPreference: () => agentState.settings?.wakeLockPreference ?? 'ask_every_time',
        tsGen: deps.tsGen,
      });

      // Register capability awareness tools
      if (deps.wakeLockManager) {
        toolRegistry.register(createRuntimeGetCapabilitySnapshotHandler({
          environmentState,
          toolRegistry,
          wakeLockManager: deps.wakeLockManager,
          getWakeLockPreference: () => agentState.settings?.wakeLockPreference ?? 'ask_every_time',
          mcpConnectionManager: deps.mcpConnectionManager,
          getBridgeStatus: deps.bridgeStore ? () => deps.bridgeStore!.getState().bridgeStatus : undefined,
          getBridgeHealth: deps.bridgeStore ? () => deps.bridgeStore!.getState().bridgeHealth : undefined,
          getBridgeCapabilities: deps.bridgeStore ? () => deps.bridgeStore!.getState().capabilities : undefined,
          getBridgeConnected: deps.bridgeStore ? () => deps.bridgeStore!.getState().sessionState === 'active' : undefined,
          getBridgePort: deps.bridgeStore ? () => deps.bridgeStore!.getState().configuredPort : undefined,
          getBridgeConfiguredByUser: deps.bridgeStore ? () => deps.bridgeStore!.getState().bridgeConfiguredByUser : undefined,
          getBridgeAutoReconnectEnabled: deps.bridgeStore ? () => deps.bridgeStore!.getState().autoReconnectEnabled : undefined,
          getBridgeActivationState: deps.bridgeStore ? () => deps.bridgeStore!.getState().activationState : undefined,
        }));
        toolRegistry.register(createRuntimeAssessLongRunningRiskHandler({
          wakeLockManager: deps.wakeLockManager,
          getWakeLockPreference: () => agentState.settings?.wakeLockPreference ?? 'ask_every_time',
          wakeLockAvailable: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
        }));
      }

      // Bridge tools
      if (deps.bridgeStore) {
        const bs = deps.bridgeStore;
        toolRegistry.register(createBridgeGetStatusHandler({
          getBridgeStatus: () => bs.getState().bridgeStatus,
          getBridgeHealth: () => bs.getState().bridgeHealth,
          getCapabilities: () => bs.getState().capabilities,
          getActivationState: () => bs.getState().activationState,
          getConfiguredPort: () => bs.getState().configuredPort,
          getRuntimePort: () => bs.getState().port,
          getBridgeConfiguredByUser: () => bs.getState().bridgeConfiguredByUser,
          getAutoReconnectEnabled: () => bs.getState().autoReconnectEnabled,
        }));
        toolRegistry.register(createBridgeGetCapabilitiesHandler({
          getCapabilities: () => bs.getState().capabilities,
        }));
        toolRegistry.register(createBridgeGetDownloadLinkHandler({
          getDownloadUrl: () => bs.getState().downloadUrl,
          getPlatform: () => bs.getState().bridgeHealth?.os?.platform ?? null,
        }));
        toolRegistry.register(createBridgeOpenAppHandler({
          launchBridge: () => bs.getState().launchBridge(),
        }));
        toolRegistry.register(createBridgeGetRecommendationForTaskHandler({
          getBridgeStatus: () => bs.getState().bridgeStatus,
          getBridgeConnected: () => bs.getState().sessionState === 'active',
          getBridgeCapabilities: () => bs.getState().capabilities,
          getMcpServersWithIncompatibility: () => [],
          getFilesystemHandleCount: () => environmentState.getState().filesystemHandles.size,
        }));

        // System info handler (always registered — has browser fallback)
        const isBridgeSystemInfoCapable = () =>
          bs.getState().sessionState === 'active' && bs.getState().capabilities.includes('system_info');
        const isBridgeSystemToolsCapable = () =>
          bs.getState().sessionState === 'active' && bs.getState().capabilities.includes('system_tools');

        const executionSecretTracker = getGlobalExecutionSecretTracker();

        toolRegistry.register(createSystemGetOsInfoHandler({
          getSystemInfo: () => bs.getState().getHttpClient()!.getSystemInfo(),
          getBrowserOsInfo: () => ({ platform: navigator.platform, userAgent: navigator.userAgent }),
          isBridgeCapable: isBridgeSystemInfoCapable,
        }));

        // System tools handlers (require bridge + system_tools capability)
        toolRegistry.register(createSystemListToolsHandler({
          listSystemTools: () => bs.getState().getHttpClient()!.listSystemTools(),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemLocateToolsHandler({
          locateSystemTools: (req) => bs.getState().getHttpClient()!.locateSystemTools(req),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemInstallToolHandler({
          installSystemTool: (req) => bs.getState().getHttpClient()!.installSystemTool(req),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemExecuteCommandHandler({
          executeSystemCommand: (req) => bs.getState().getHttpClient()!.executeSystemCommand(req),
          isBridgeCapable: isBridgeSystemToolsCapable,
          decryptSecret: (secretId) => decryptSecretFromVault(secretId as import('@/types').UUIDv7, deps.secretRepo),
          executionSecretTracker,
        }));
        toolRegistry.register(createSystemListCommandRunsHandler({
          listCommandRuns: () => bs.getState().getHttpClient()!.listCommandRuns(),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemGetCommandRunHandler({
          getCommandRun: (runId) => bs.getState().getHttpClient()!.getCommandRun(runId),
          isBridgeCapable: isBridgeSystemToolsCapable,
          executionSecretTracker,
        }));
        toolRegistry.register(createSystemTerminateCommandRunHandler({
          terminateCommandRun: (runId) => bs.getState().getHttpClient()!.terminateCommandRun(runId),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));

        // Tool install recipes handlers (require bridge + tool_install_recipes capability)
        const isBridgeToolInstallRecipesCapable = () =>
          bs.getState().sessionState === 'active' && bs.getState().capabilities.includes('tool_install_recipes');

        toolRegistry.register(createSystemListInstallRecipesHandler({
          listToolRecipes: () => bs.getState().getHttpClient()!.listToolRecipes(),
          isBridgeCapable: isBridgeToolInstallRecipesCapable,
        }));
        toolRegistry.register(createSystemResolveInstallRecipeHandler({
          resolveToolRecipe: (req) => bs.getState().getHttpClient()!.resolveToolRecipe(req),
          isBridgeCapable: isBridgeToolInstallRecipesCapable,
        }));
      }

      // Build environment data from state store for system prompt
      const envState = environmentState.getState();
      const mcpServerSummaries = [...envState.mcpServers.values()].map(s => ({
        serverId: s.serverId,
        serverName: s.serverName,
        status: s.status,
        toolCount: s.toolCount,
      }));

      const toolSummaries = toolRegistry.summaries();
      const registeredToolNames = toolSummaries.map(t => t.name);
      const hasWorkspaceManage = registeredToolNames.includes('workspace_manage');
      console.info('[run] Registered tools (%d total, workspace_manage=%s):', registeredToolNames.length, hasWorkspaceManage, registeredToolNames);
      const skillSummaries = skillRegistry.summaries();
      const memoryCount = await deps.memoryRepo.count();
      const isProviderConfigured = llmProvider.id !== 'local-fallback';

      // Query active workspaces for the capability snapshot
      const activeWorkspaces: Array<{ workspaceId: string; skillId: string; skillName: string; name: string; status: string; currentPhase: string | null }> = [];
      if (deps.skillWorkspaceRepo) {
        const allActive = await deps.skillWorkspaceRepo.getByStatus('active');
        for (const ws of allActive) {
          const skill = skillRegistry.resolve(ws.skillId);
          activeWorkspaces.push({
            workspaceId: ws.id,
            skillId: ws.skillId,
            skillName: skill?.definition?.slug ?? 'unknown',
            name: ws.name,
            status: ws.status,
            currentPhase: ws.currentPhase,
          });
        }
      }

      // Query active workspace runs, pending inputs, and bridge jobs for the snapshot
      const activeWorkspaceRuns: Array<{
        runId: string; workspaceId: string; skillId: string; status: string;
        currentPhase: string | null; currentStep: string | null;
        waitingFor: { kind: string; prompt: string | null };
        recovery: { recoverable: boolean; dirty: boolean };
      }> = [];
      let pendingUserInputRequestCount = 0;
      let activeBridgeJobCount = 0;
      if (deps.workspaceRunRepo) {
        const allRuns = await deps.workspaceRunRepo.getAll();
        for (const run of allRuns) {
          if (isActiveStatus(run.status)) {
            activeWorkspaceRuns.push({
              runId: run.id,
              workspaceId: run.workspaceId,
              skillId: run.skillId,
              status: run.status,
              currentPhase: run.currentPhase,
              currentStep: run.currentStep,
              waitingFor: { kind: run.waitingFor.kind, prompt: run.waitingFor.prompt },
              recovery: { recoverable: run.recovery.recoverable, dirty: run.recovery.dirty },
            });
          }
        }
      }
      if (deps.userInputRequestRepo) {
        const allInputs = await deps.userInputRequestRepo.getAll();
        pendingUserInputRequestCount = allInputs.filter((r) => r.status === 'pending').length;
      }
      if (deps.bridgeJobRefRepo) {
        const allJobs = await deps.bridgeJobRefRepo.getAll();
        activeBridgeJobCount = allJobs.filter((j) => j.status === 'queued' || j.status === 'running').length;
      }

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
        wakeLockAvailable: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
        mcpServers: mcpServerSummaries,
        filesystemHandleCount: envState.filesystemHandles.size,
        schedulerTaskCount: envState.schedulerTasks.size,
        activeWorkspaces,
        activeWorkspaceRuns,
        pendingUserInputRequestCount,
        activeBridgeJobCount,
        bridgeStatus: deps.bridgeStore?.getState().bridgeStatus,
        bridgeVersion: deps.bridgeStore?.getState().bridgeHealth?.bridgeVersion ?? null,
        bridgeCapabilities: deps.bridgeStore?.getState().capabilities,
        bridgePort: deps.bridgeStore?.getState().port,
        bridgeConfiguredPort: deps.bridgeStore?.getState().configuredPort,
        bridgeActivationState: deps.bridgeStore?.getState().activationState,
        bridgeConfiguredByUser: deps.bridgeStore?.getState().bridgeConfiguredByUser,
        bridgeAutoReconnectEnabled: deps.bridgeStore?.getState().autoReconnectEnabled,
        bridgeSessionValid: deps.bridgeStore?.getState().sessionState === 'active',
        bridgeConnected: deps.bridgeStore?.getState().sessionState === 'active',
      });

      const policyEngine = createUnifiedPolicyEngine({
        policyConfigProvider: () => ({
          policySet: agentState.policySet,
          agentSettings: agentState.settings,
          skillOverrides: {},
        }),
        eventBus: deps.eventBus,
        idGen: deps.idGen,
        tsGen: deps.tsGen,
      });

      await executeRun(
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
          runtimeCapabilities,
          policyEngine,
          approvalRequestRepo: deps.approvalRequestRepo,
          approvalDecisionRepo: deps.approvalDecisionRepo,
          compactionConfig: {
            maxMessages: agentState.settings?.compactionThresholds.maxTurns ?? 40,
            preserveRecentCount: agentState.settings?.compactionThresholds.preserveRecentTurns ?? 12,
          },
          summarizer: createDefaultSummarizer(),
          checkpointWriter: deps.runCheckpointRepo,
          abortSignal: input.abortSignal,

          activeWorkspaceId: input.activeWorkspaceId,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        },
        input.sessionId,
        'user_message',
        input.userMessage,
        details.messages,
        details.checkpoints,
        [],
        input.retriedFromRunId,
      );
    },

    async resumeFromCheckpoint(input: ChatRuntimeResumeInput): Promise<void> {
      if (!deps.runCheckpointRepo) {
        throw new Error('Run checkpoint repository not configured');
      }

      const checkpoint = await deps.runCheckpointRepo.get(input.checkpointId);
      if (!checkpoint) {
        throw new Error(`Checkpoint not found: ${input.checkpointId}`);
      }

      const details = await getSessionWithDetails(
        deps.sessionRepo,
        deps.messageRepo,
        deps.checkpointRepo,
        input.sessionId,
      );
      if (!details) {
        throw new Error(`Session not found: ${input.sessionId}`);
      }

      const agentState = await loadAgentStateBundle(deps.agentDocumentRepo);
      const llmProvider = await resolveLlmProvider(agentState.settings, deps.secretRepo);
      const toolRegistry = createToolRegistry();
      const skillRegistry = createSkillRegistry();

      await registerInstalledSkills(skillRegistry, deps.definitionRepo, deps.versionRepo, deps.instanceRepo);

      // Register all tools (same as run)
      registerDefaultTools(toolRegistry, deps);

      // Register MCP tools from connected servers (resume path)
      if (deps.mcpConnectionManager) {
        registerMcpTools(toolRegistry, deps.mcpConnectionManager, {
          eventBus: deps.eventBus,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        });
        const mcpCM = deps.mcpConnectionManager;
        toolRegistry.register(createMcpListToolsHandler({
          listConnectedServers: () => {
            const caps = mcpCM.getAllConnectedCapabilities();
            return [...caps.entries()].map(([id, { serverName }]) => ({
              serverId: id,
              name: serverName,
              status: mcpCM.getStatus(id),
            }));
          },
          listToolsForServer: (serverId) => {
            const caps = mcpCM.getCapabilities(serverId as UUIDv7);
            if (!caps) return [];
            const entry = mcpCM.getAllConnectedCapabilities().get(serverId as UUIDv7);
            const serverName = entry?.serverName ?? serverId;
            return caps.tools.map(t => ({
              name: t.name,
              description: t.description,
              registeredAs: mcpToolName(serverName, t.name),
            }));
          },
        }));
      }

      toolRegistry.register(createSelfModifyDocumentHandler({
        applyPatch: async (documentType, patch) => {
          const result = await applySelfModification(
            { agentDocumentRepo: deps.agentDocumentRepo, changeLogRepo: deps.changeLogRepo, eventBus: deps.eventBus, idGen: deps.idGen, tsGen: deps.tsGen },
            { documentType: documentType as import('@/types').AgentDocumentType, patch },
            deps.idGen(),
          );
          return { newVersion: result.newVersion ?? 1 };
        },
      }));

      toolRegistry.register(createMemoryWriteHandler({
        agentId: deps.agentId,
        sessionId: input.sessionId,
        embeddingProvider,
        memoryRepo: deps.memoryRepo,
        idGen: deps.idGen,
        tsGen: deps.tsGen,
      }));

      const skillStorageFns = createInMemorySkillStorage();

      const platformDeps = buildPlatformDepsFromBridgeStore(deps.bridgeStore);

      const marketplaceHandler = createMarketplaceHandler({
        marketplaceServiceDeps: {
          repositoryAdapter: deps.repositoryAdapter ?? createNoopRepositoryAdapter(),
          repositorySourceRepo: deps.repositorySourceRepo ?? createNoopRepositorySourceRepo(),
          installedSkillRepo: deps.installedSkillRepo,
          updateRecordRepo: deps.updateRecordRepo,
          cachedMetaRepo: deps.cachedMetaRepo,
          packageRepo: deps.packageRepo,
          skillRegistry,
          toolRegistry,
          embeddingProvider: deps.embeddingProvider,
          embeddingCacheRepo: deps.embeddingCacheRepo,
          platformDeps,
          definitionRepo: deps.definitionRepo,
          versionRepo: deps.versionRepo,
          instanceRepo: deps.instanceRepo,
          idGen: deps.idGen,
          tsGen: deps.tsGen,
        },
      });

      // Build workspace service for skill execution in resume path (if repos available)
      const resumeSkillExecWorkspaceService = (deps.skillWorkspaceRepo && deps.skillWorkspaceArtifactRepo && deps.skillWorkspaceApprovalRefRepo)
        ? new SkillWorkspaceService(deps.skillWorkspaceRepo, deps.skillWorkspaceArtifactRepo, deps.skillWorkspaceApprovalRefRepo)
        : undefined;

      // Build lifecycle service for flow/agentic skill execution in resume path
      const resumeLifecycleService = (deps.workspaceRunRepo && deps.userInputRequestRepo && deps.bridgeJobRefRepo
          && deps.workspaceRunCheckpointRepo && deps.workspaceRunEventRepo)
        ? createWorkspaceRunLifecycleService({
            runRepo: deps.workspaceRunRepo,
            checkpointRepo: deps.workspaceRunCheckpointRepo,
            eventRepo: deps.workspaceRunEventRepo,
            inputRepo: deps.userInputRequestRepo,
            bridgeJobRepo: deps.bridgeJobRefRepo,
            generateId: deps.idGen,
            now: deps.tsGen,
          })
        : undefined;

      toolRegistry.register(createSkillExecuteHandler({
        execute: async (skillId, args, workspaceId?) => {
          const skill = skillRegistry.resolve(skillId);
          if (!skill) throw new Error(`Skill not found: ${skillId}. Use the skill instance UUID, not a slug or name.`);
          const resolvedSkillId = skill.instance.id;
          const skillResolveBindingFn = async (bindingName: string) =>
            resolveBinding('skill', resolvedSkillId, bindingName, deps.bindingRepo, deps.secretRepo, { targetType: 'skill', targetId: resolvedSkillId }, deps.tsGen);
          const skillOAuthTokenStore = createPersistentOAuthTokenStore(deps.oauthTokenRepo, resolvedSkillId, deps.tsGen);
          const skillOAuthFlowInitiator = createBrowserOAuthFlowInitiator({ resolveBindingFn: skillResolveBindingFn, fetchFn: (...a: Parameters<typeof fetch>) => fetch(...a) });
          const skillWasmCache = createInMemoryWasmCache();

          const resumeRouterDeps: ExecutionModeRouterDeps = {
            toolRegistry, eventBus: deps.eventBus, llmProvider, idGen: deps.idGen, tsGen: deps.tsGen,
            resolveBindingFn: skillResolveBindingFn, storageFns: skillStorageFns,
            oauthTokenStore: skillOAuthTokenStore, oauthFlowInitiator: skillOAuthFlowInitiator,
            wasmModuleCache: skillWasmCache,
            wasmFetchFn: (...a: Parameters<typeof fetch>) => fetch(...a),
            fetchFn: (...a: Parameters<typeof fetch>) => fetch(...a),
            workspaceService: resumeSkillExecWorkspaceService,
            workspaceId: workspaceId as UUIDv7 | undefined,
            bridgeClient: deps.bridgeStore?.getState().getHttpClient?.() ?? undefined,
            lifecycleService: resumeLifecycleService,
          };

          const execResult = await routeSkillExecution(
            resumeRouterDeps,
            { skillId: resolvedSkillId, executionId: deps.idGen(), runId: deps.idGen(), args, timeout: skill.version.manifest.sandbox?.maxExecutionMs ?? 30_000 },
            { manifest: skill.version.manifest, moduleSource: skill.version.moduleSource, compiledModule: skill.version.compiledModule, skillName: skill.definition.slug },
          );
          return {
            result: execResult.result,
            error: execResult.error ?? null,
            duration: execResult.totalDuration,
            hasViews: (skill.version.manifest.views?.length ?? 0) > 0 && skill.version.uiModuleSource != null,
            slug: skill.definition.slug,
            skillId: skill.definition.id,
            workspaceId: workspaceId ?? (execResult.result as Record<string, unknown> | null)?.workspaceId as string | null ?? null,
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

      toolRegistry.register(createSkillListInstalledHandler({ listInstalled: async () => skillRegistry.summaries() }));

      toolRegistry.register(createSkillSearchInstalledHandler({
        search: async (query, limit) => searchInstalledSkills(
          query,
          skillRegistry.summaries(),
          embeddingProvider,
          limit,
        ),
      }));

      toolRegistry.register(createAgentReadDocumentHandler({
        readDocument: async (documentType) => {
          const bundle = await loadAgentStateBundle(deps.agentDocumentRepo);
          const docMap: Record<string, Record<string, unknown> | null> = {
            agent_profile: bundle.profile as Record<string, unknown> | null,
            identity_definition: bundle.identity as Record<string, unknown> | null,
            soul_definition: bundle.soul as Record<string, unknown> | null,
            user_model: bundle.userModel as Record<string, unknown> | null,
            policy_set: bundle.policySet as Record<string, unknown> | null,
            agent_settings: bundle.settings as Record<string, unknown> | null,
          };
          return docMap[documentType] ?? null;
        },
      }));

      const inlineVectorClient: VectorSearchClient = {
        async search(query, candidates, limit) {
          const scored = candidates.map((c) => ({ id: c.id, score: cosineSimilarity(query, c.vector) }));
          scored.sort((a, b) => b.score - a.score);
          return scored.slice(0, limit);
        },
      };
      const vectorClient = deps.vectorSearchClient ?? inlineVectorClient;

      toolRegistry.register(createMemorySearchHandler({
        search: async (query, options) => {
          const searchResult = await searchMemories(
            { text: query, embedding: null, limit: options.limit ?? 10, categories: (options.categories as MemoryCategory[] | undefined) ?? null, tags: options.tags ?? null, minConfidence: null, minImportance: null },
            embeddingProvider, deps.memoryRepo, vectorClient,
          );
          return { results: searchResult.entries.map((e) => ({ id: e.id, category: e.category, content: e.content, confidence: e.confidence, importance: e.importance, tags: e.tags, createdAt: e.createdAt })), scores: searchResult.scores };
        },
      }));

      toolRegistry.register(createMarketplaceGetDetailsHandler({
        getDetails: async (sourceRepositoryId, skillSlug) => await marketplaceHandler.handleGetDetails(sourceRepositoryId, skillSlug),
      }));

      toolRegistry.register(createSkillUninstallHandler({
        uninstall: async (skillId) => {
          const pkg = await deps.packageRepo.get(skillId);
          if (!pkg) throw new Error(`Skill not found: ${skillId}`);
          skillRegistry.unregister(skillId);
          const installedRecord = await deps.installedSkillRepo.get(skillId);
          if (installedRecord) {
            await deps.installedSkillRepo.delete(skillId);
          }
          await deps.packageRepo.delete(skillId);
          return { skillId: pkg.id, name: pkg.name, status: 'uninstalled' };
        },
      }));

      toolRegistry.register(createRequestApprovalHandler({
        createRequest: async (action, reason, options) => {
          if (!deps.approvalRequestRepo || !deps.approvalDecisionRepo) throw new Error('Approval repositories not configured');
          const request = await createApprovalRequest(
            { approvalRequestRepo: deps.approvalRequestRepo, approvalDecisionRepo: deps.approvalDecisionRepo, eventBus: deps.eventBus, idGen: deps.idGen, tsGen: deps.tsGen },
            deps.idGen(), input.sessionId, action, reason, options, null,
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
          const result = await runCompaction(deps.messageRepo, deps.checkpointRepo, input.sessionId, config, createDefaultSummarizer(), deps.idGen, deps.tsGen);
          return { checkpointId: result.checkpointId ?? deps.idGen(), messagesCompacted: result.messagesProcessed };
        },
      }));

      const skillGenDeps = { llmProvider, packageRepo: deps.packageRepo, skillRegistry, toolRegistry, idGen: deps.idGen, tsGen: deps.tsGen };

      toolRegistry.register(createSkillGenerateLocalHandler({
        generate: async (description, constraints) => {
          deps.eventBus.emit({ eventId: deps.idGen(), runId: deps.idGen(), timestamp: deps.tsGen(), type: 'skill.generate.started', payload: { description, fallbackAfterSearch: false } });
          const result = await generateSkill(skillGenDeps, description, constraints);
          if (result.status === 'success') {
            deps.eventBus.emit({ eventId: deps.idGen(), runId: deps.idGen(), timestamp: deps.tsGen(), type: 'skill.generate.completed', payload: { skillId: result.skillId, skillName: result.skillName } });
          }
          return result;
        },
        generateWithContext: async (partialContext, userProvidedOAuth) => {
          const result = await generateSkillWithContext(skillGenDeps, partialContext, userProvidedOAuth);
          if (result.status === 'success') {
            deps.eventBus.emit({ eventId: deps.idGen(), runId: deps.idGen(), timestamp: deps.tsGen(), type: 'skill.generate.completed', payload: { skillId: result.skillId, skillName: result.skillName } });
          }
          return result;
        },
      }));

      toolRegistry.register(createSkillUpdateLocalHandler({
        update: async (skillId, changes) => updateSkillWithLlm(
          { llmProvider, packageRepo: deps.packageRepo, skillRegistry, toolRegistry, idGen: deps.idGen, tsGen: deps.tsGen },
          skillId, changes,
        ),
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

      // Filesystem capability tools
      if (deps.filesystemHandleRepo) {
        const fsRunId = deps.idGen();
        const browserApiAvailable = isFileSystemAccessSupported();

        const browserProvider = browserApiAvailable
          ? createFileSystemCapabilityProvider({
              handleRepo: deps.filesystemHandleRepo,
              permissionManager: createPermissionManager({
                eventBus: deps.eventBus, idGen: deps.idGen, tsGen: deps.tsGen, runId: fsRunId,
              }),
              eventBus: deps.eventBus, idGen: deps.idGen, tsGen: deps.tsGen, runId: fsRunId,
              showOpenFilePicker: () => window.showOpenFilePicker(),
              showDirectoryPicker: () => window.showDirectoryPicker(),
            })
          : createInputElementProvider({
              eventBus: deps.eventBus, idGen: deps.idGen, tsGen: deps.tsGen, runId: fsRunId,
            });

        const fsProvider = createFilesystemRouter({
          browserProvider,
          bridgeClient: deps.bridgeStore?.getState().getHttpClient?.() ?? null,
          getBridgeAvailable: deps.bridgeStore
            ? () => deps.bridgeStore!.getState().sessionState === 'active'
            : () => false,
          getPreference: () =>
            agentState.settings?.bridgeCapabilityPreferences?.filesystem ?? 'auto',
          isBrowserApiAvailable: () => browserApiAvailable,
          eventBus: deps.eventBus, idGen: deps.idGen, tsGen: deps.tsGen, runId: fsRunId,
        });

        const fsSkillId = deps.agentId;
        toolRegistry.register(createFilesystemOpenFileHandler({ provider: fsProvider, skillId: fsSkillId }));
        toolRegistry.register(createFilesystemOpenDirectoryHandler({ provider: fsProvider, skillId: fsSkillId }));
        toolRegistry.register(createFilesystemReadFileHandler({ provider: fsProvider, skillId: fsSkillId }));
        toolRegistry.register(createFilesystemWriteFileHandler({ provider: fsProvider, skillId: fsSkillId }));
      }

      // Create EnvironmentStateStore for resume path
      const environmentState = await createEnvironmentStateStore({
        eventBus: deps.eventBus,
        mcpConnectionManager: deps.mcpConnectionManager,
        filesystemHandleRepo: deps.filesystemHandleRepo,
        scheduledTaskRepo: deps.scheduledTaskRepo,
        wakeLockManager: deps.wakeLockManager,
        getWakeLockPreference: () => agentState.settings?.wakeLockPreference ?? 'ask_every_time',
        tsGen: deps.tsGen,
      });

      // Register capability awareness tools (resume path)
      if (deps.wakeLockManager) {
        toolRegistry.register(createRuntimeGetCapabilitySnapshotHandler({
          environmentState,
          toolRegistry,
          wakeLockManager: deps.wakeLockManager,
          getWakeLockPreference: () => agentState.settings?.wakeLockPreference ?? 'ask_every_time',
          mcpConnectionManager: deps.mcpConnectionManager,
          getBridgeStatus: deps.bridgeStore ? () => deps.bridgeStore!.getState().bridgeStatus : undefined,
          getBridgeHealth: deps.bridgeStore ? () => deps.bridgeStore!.getState().bridgeHealth : undefined,
          getBridgeCapabilities: deps.bridgeStore ? () => deps.bridgeStore!.getState().capabilities : undefined,
          getBridgeConnected: deps.bridgeStore ? () => deps.bridgeStore!.getState().sessionState === 'active' : undefined,
          getBridgePort: deps.bridgeStore ? () => deps.bridgeStore!.getState().configuredPort : undefined,
          getBridgeConfiguredByUser: deps.bridgeStore ? () => deps.bridgeStore!.getState().bridgeConfiguredByUser : undefined,
          getBridgeAutoReconnectEnabled: deps.bridgeStore ? () => deps.bridgeStore!.getState().autoReconnectEnabled : undefined,
          getBridgeActivationState: deps.bridgeStore ? () => deps.bridgeStore!.getState().activationState : undefined,
        }));
        toolRegistry.register(createRuntimeAssessLongRunningRiskHandler({
          wakeLockManager: deps.wakeLockManager,
          getWakeLockPreference: () => agentState.settings?.wakeLockPreference ?? 'ask_every_time',
          wakeLockAvailable: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
        }));
      }

      // Bridge tools (resume path)
      if (deps.bridgeStore) {
        const bs = deps.bridgeStore;
        toolRegistry.register(createBridgeGetStatusHandler({
          getBridgeStatus: () => bs.getState().bridgeStatus,
          getBridgeHealth: () => bs.getState().bridgeHealth,
          getCapabilities: () => bs.getState().capabilities,
          getActivationState: () => bs.getState().activationState,
          getConfiguredPort: () => bs.getState().configuredPort,
          getRuntimePort: () => bs.getState().port,
          getBridgeConfiguredByUser: () => bs.getState().bridgeConfiguredByUser,
          getAutoReconnectEnabled: () => bs.getState().autoReconnectEnabled,
        }));
        toolRegistry.register(createBridgeGetCapabilitiesHandler({
          getCapabilities: () => bs.getState().capabilities,
        }));
        toolRegistry.register(createBridgeGetDownloadLinkHandler({
          getDownloadUrl: () => bs.getState().downloadUrl,
          getPlatform: () => bs.getState().bridgeHealth?.os?.platform ?? null,
        }));
        toolRegistry.register(createBridgeOpenAppHandler({
          launchBridge: () => bs.getState().launchBridge(),
        }));
        toolRegistry.register(createBridgeGetRecommendationForTaskHandler({
          getBridgeStatus: () => bs.getState().bridgeStatus,
          getBridgeConnected: () => bs.getState().sessionState === 'active',
          getBridgeCapabilities: () => bs.getState().capabilities,
          getMcpServersWithIncompatibility: () => [],
          getFilesystemHandleCount: () => environmentState.getState().filesystemHandles.size,
        }));

        // System info handler (resume path — always registered, has browser fallback)
        const isBridgeSystemInfoCapable = () =>
          bs.getState().sessionState === 'active' && bs.getState().capabilities.includes('system_info');
        const isBridgeSystemToolsCapable = () =>
          bs.getState().sessionState === 'active' && bs.getState().capabilities.includes('system_tools');

        const executionSecretTracker = getGlobalExecutionSecretTracker();

        toolRegistry.register(createSystemGetOsInfoHandler({
          getSystemInfo: () => bs.getState().getHttpClient()!.getSystemInfo(),
          getBrowserOsInfo: () => ({ platform: navigator.platform, userAgent: navigator.userAgent }),
          isBridgeCapable: isBridgeSystemInfoCapable,
        }));

        toolRegistry.register(createSystemListToolsHandler({
          listSystemTools: () => bs.getState().getHttpClient()!.listSystemTools(),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemLocateToolsHandler({
          locateSystemTools: (req) => bs.getState().getHttpClient()!.locateSystemTools(req),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemInstallToolHandler({
          installSystemTool: (req) => bs.getState().getHttpClient()!.installSystemTool(req),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemExecuteCommandHandler({
          executeSystemCommand: (req) => bs.getState().getHttpClient()!.executeSystemCommand(req),
          isBridgeCapable: isBridgeSystemToolsCapable,
          decryptSecret: (secretId) => decryptSecretFromVault(secretId as import('@/types').UUIDv7, deps.secretRepo),
          executionSecretTracker,
        }));
        toolRegistry.register(createSystemListCommandRunsHandler({
          listCommandRuns: () => bs.getState().getHttpClient()!.listCommandRuns(),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));
        toolRegistry.register(createSystemGetCommandRunHandler({
          getCommandRun: (runId) => bs.getState().getHttpClient()!.getCommandRun(runId),
          isBridgeCapable: isBridgeSystemToolsCapable,
          executionSecretTracker,
        }));
        toolRegistry.register(createSystemTerminateCommandRunHandler({
          terminateCommandRun: (runId) => bs.getState().getHttpClient()!.terminateCommandRun(runId),
          isBridgeCapable: isBridgeSystemToolsCapable,
        }));

        // Tool install recipes handlers (require bridge + tool_install_recipes capability)
        const isBridgeToolInstallRecipesCapable = () =>
          bs.getState().sessionState === 'active' && bs.getState().capabilities.includes('tool_install_recipes');

        toolRegistry.register(createSystemListInstallRecipesHandler({
          listToolRecipes: () => bs.getState().getHttpClient()!.listToolRecipes(),
          isBridgeCapable: isBridgeToolInstallRecipesCapable,
        }));
        toolRegistry.register(createSystemResolveInstallRecipeHandler({
          resolveToolRecipe: (req) => bs.getState().getHttpClient()!.resolveToolRecipe(req),
          isBridgeCapable: isBridgeToolInstallRecipesCapable,
        }));
      }

      const envState = environmentState.getState();
      const mcpServerSummaries = [...envState.mcpServers.values()].map(s => ({
        serverId: s.serverId,
        serverName: s.serverName,
        status: s.status,
        toolCount: s.toolCount,
      }));

      // Query active workspaces for the capability snapshot
      const resumeActiveWorkspaces: Array<{ workspaceId: string; skillId: string; skillName: string; name: string; status: string; currentPhase: string | null }> = [];
      if (deps.skillWorkspaceRepo) {
        const allActive = await deps.skillWorkspaceRepo.getByStatus('active');
        for (const ws of allActive) {
          const skill = skillRegistry.resolve(ws.skillId);
          resumeActiveWorkspaces.push({
            workspaceId: ws.id,
            skillId: ws.skillId,
            skillName: skill?.definition?.slug ?? 'unknown',
            name: ws.name,
            status: ws.status,
            currentPhase: ws.currentPhase,
          });
        }
      }

      // Query active workspace runs, pending inputs, and bridge jobs for the resume snapshot
      const resumeActiveRuns: Array<{
        runId: string; workspaceId: string; skillId: string; status: string;
        currentPhase: string | null; currentStep: string | null;
        waitingFor: { kind: string; prompt: string | null };
        recovery: { recoverable: boolean; dirty: boolean };
      }> = [];
      let resumePendingInputCount = 0;
      let resumeActiveBridgeJobCount = 0;
      if (deps.workspaceRunRepo) {
        const allRuns = await deps.workspaceRunRepo.getAll();
        for (const run of allRuns) {
          if (isActiveStatus(run.status)) {
            resumeActiveRuns.push({
              runId: run.id, workspaceId: run.workspaceId, skillId: run.skillId,
              status: run.status, currentPhase: run.currentPhase, currentStep: run.currentStep,
              waitingFor: { kind: run.waitingFor.kind, prompt: run.waitingFor.prompt },
              recovery: { recoverable: run.recovery.recoverable, dirty: run.recovery.dirty },
            });
          }
        }
      }
      if (deps.userInputRequestRepo) {
        const allInputs = await deps.userInputRequestRepo.getAll();
        resumePendingInputCount = allInputs.filter((r) => r.status === 'pending').length;
      }
      if (deps.bridgeJobRefRepo) {
        const allJobs = await deps.bridgeJobRefRepo.getAll();
        resumeActiveBridgeJobCount = allJobs.filter((j) => j.status === 'queued' || j.status === 'running').length;
      }

      const runtimeCapabilities = buildRuntimeCapabilitySnapshot({
        llmProvider,
        settings: agentState.settings,
        toolSummaries: toolRegistry.summaries(),
        skillSummaries: skillRegistry.summaries(),
        memoryCount: await deps.memoryRepo.count(),
        hasApiKey: llmProvider.id !== 'local-fallback',
        vaultHasSecrets: llmProvider.id !== 'local-fallback',
        onboardingStage: resolveOnboardingStage(agentState.bootstrapDefinition),
        locale: agentState.settings?.preferredLanguage ?? 'en',
        pendingApprovalCount: 0,
        wakeLockAvailable: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
        mcpServers: mcpServerSummaries,
        filesystemHandleCount: envState.filesystemHandles.size,
        schedulerTaskCount: envState.schedulerTasks.size,
        activeWorkspaces: resumeActiveWorkspaces,
        activeWorkspaceRuns: resumeActiveRuns,
        pendingUserInputRequestCount: resumePendingInputCount,
        activeBridgeJobCount: resumeActiveBridgeJobCount,
        bridgeStatus: deps.bridgeStore?.getState().bridgeStatus,
        bridgeVersion: deps.bridgeStore?.getState().bridgeHealth?.bridgeVersion ?? null,
        bridgeCapabilities: deps.bridgeStore?.getState().capabilities,
        bridgePort: deps.bridgeStore?.getState().port,
        bridgeConfiguredPort: deps.bridgeStore?.getState().configuredPort,
        bridgeActivationState: deps.bridgeStore?.getState().activationState,
        bridgeConfiguredByUser: deps.bridgeStore?.getState().bridgeConfiguredByUser,
        bridgeAutoReconnectEnabled: deps.bridgeStore?.getState().autoReconnectEnabled,
        bridgeSessionValid: deps.bridgeStore?.getState().sessionState === 'active',
        bridgeConnected: deps.bridgeStore?.getState().sessionState === 'active',
      });

      const resumePolicyEngine = createUnifiedPolicyEngine({
        policyConfigProvider: () => ({
          policySet: agentState.policySet,
          agentSettings: agentState.settings,
          skillOverrides: {},
        }),
        eventBus: deps.eventBus,
        idGen: deps.idGen,
        tsGen: deps.tsGen,
      });

      await executeRunFromCheckpoint(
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
          runtimeCapabilities,
          policyEngine: resumePolicyEngine,
          approvalRequestRepo: deps.approvalRequestRepo,
          approvalDecisionRepo: deps.approvalDecisionRepo,
          compactionConfig: {
            maxMessages: agentState.settings?.compactionThresholds.maxTurns ?? 40,
            preserveRecentCount: agentState.settings?.compactionThresholds.preserveRecentTurns ?? 12,
          },
          summarizer: createDefaultSummarizer(),
          checkpointWriter: deps.runCheckpointRepo,
          abortSignal: input.abortSignal,

          idGen: deps.idGen,
          tsGen: deps.tsGen,
        },
        input.sessionId,
        checkpoint,
        input.interruptedRunId,
        input.trigger ?? 'recovery',
        input.bypassApprovalToolCallIds ?? new Set(),
        input.deniedToolCallIds ?? new Set(),
      );
    },
  };
}

function registerDefaultTools(
  toolRegistry: ReturnType<typeof createToolRegistry>,
  deps: ChatRuntimeRunnerDeps,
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

  if (deps.wakeLockManager) {
    toolRegistry.register(createDeviceRequestWakeLockHandler({ wakeLockManager: deps.wakeLockManager }));
    toolRegistry.register(createDeviceReleaseWakeLockHandler({ wakeLockManager: deps.wakeLockManager }));
    toolRegistry.register(createRuntimeGetWakeLockStatusHandler({ wakeLockManager: deps.wakeLockManager }));
  }

  // Agent-driven MCP server addition
  toolRegistry.register(createMcpRequestAddServerHandler({
    eventBus: deps.eventBus,
    idGen: deps.idGen,
    tsGen: deps.tsGen,
    mcpRegistry: deps.mcpRegistry,
    mcpConnectionManager: deps.mcpConnectionManager,
  }));

  // MCP server inspection
  if (deps.mcpConnectionManager) {
    const mcpCM = deps.mcpConnectionManager;
    toolRegistry.register(createMcpInspectServerCapabilitiesHandler({
      getServerStatus: (serverId) => mcpCM.getStatus(serverId as UUIDv7),
      getServerCapabilities: (serverId) => mcpCM.getCapabilities(serverId as UUIDv7),
      getServerName: (serverId) => {
        const entry = mcpCM.getAllConnectedCapabilities().get(serverId as UUIDv7);
        return entry?.serverName;
      },
    }));
  }

  // Filesystem handles listing and relink
  if (deps.filesystemHandleRepo) {
    toolRegistry.register(createFilesystemListGrantedHandlesHandler({
      handleRepo: deps.filesystemHandleRepo,
    }));
    toolRegistry.register(createFilesystemRequestRelinkHandleHandler({
      handleRepo: deps.filesystemHandleRepo,
      eventBus: deps.eventBus,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    }));
  }

  // Capability overview
  if (deps.wakeLockManager && deps.mcpConnectionManager) {
    const mcpCM = deps.mcpConnectionManager;
    toolRegistry.register(createRuntimeGetCapabilityOverviewHandler({
      toolRegistry,
      listMcpServers: () => {
        const allCaps = mcpCM.getAllConnectedCapabilities();
        return [...allCaps.entries()].map(([id, { serverName, capabilities }]) => ({
          serverId: id,
          name: serverName,
          status: mcpCM.getStatus(id),
          toolCount: capabilities.tools.length,
        }));
      },
      wakeLockManager: deps.wakeLockManager,
      taskRepo: deps.scheduledTaskRepo ?? { getAll: async () => [], get: async () => undefined, put: async () => '', bulkPut: async () => [], delete: async () => {}, count: async () => 0, clear: async () => {}, getDueBy: async () => [] },
      handleRepo: deps.filesystemHandleRepo ?? { getAll: async () => [], get: async () => undefined, put: async () => '', bulkPut: async () => [], delete: async () => {}, count: async () => 0, clear: async () => {}, getBySkillId: async () => [], grantToSkill: async () => {}, revokeFromSkill: async () => {}, deleteBySkillId: async () => {} },
    }));
  }

  // Local MCP server exposure listing
  if (deps.exposureConfigRepo) {
    toolRegistry.register(createMcpServerListExposedHandler({
      exposureConfigRepo: deps.exposureConfigRepo,
    }));
  }

  // Skill workspace management
  if (deps.skillWorkspaceRepo && deps.skillWorkspaceArtifactRepo && deps.skillWorkspaceApprovalRefRepo) {
    const workspaceService = new SkillWorkspaceService(
      deps.skillWorkspaceRepo,
      deps.skillWorkspaceArtifactRepo,
      deps.skillWorkspaceApprovalRefRepo,
    );
    toolRegistry.register(createWorkspaceManageHandler({ workspaceService }));
    console.info('[registerDefaultTools] workspace_manage registered successfully');
  } else {
    console.warn('[registerDefaultTools] workspace_manage NOT registered — missing deps:', {
      skillWorkspaceRepo: !!deps.skillWorkspaceRepo,
      skillWorkspaceArtifactRepo: !!deps.skillWorkspaceArtifactRepo,
      skillWorkspaceApprovalRefRepo: !!deps.skillWorkspaceApprovalRefRepo,
    });
  }

  // Workspace run management tools
  if (deps.workspaceRunRepo && deps.userInputRequestRepo && deps.bridgeJobRefRepo
      && deps.workspaceRunCheckpointRepo && deps.workspaceRunEventRepo) {
    const lifecycleService = createWorkspaceRunLifecycleService({
      runRepo: deps.workspaceRunRepo,
      checkpointRepo: deps.workspaceRunCheckpointRepo,
      eventRepo: deps.workspaceRunEventRepo,
      inputRepo: deps.userInputRequestRepo,
      bridgeJobRepo: deps.bridgeJobRefRepo,
      generateId: deps.idGen,
      now: deps.tsGen,
    });

    toolRegistry.register(createRunManageHandler({
      lifecycleService,
      runRepo: deps.workspaceRunRepo,
    }));

    toolRegistry.register(createUserInputManageHandler({
      lifecycleService,
      inputRepo: deps.userInputRequestRepo,
    }));

    toolRegistry.register(createBridgeJobManageHandler({
      bridgeJobRepo: deps.bridgeJobRefRepo,
    }));
  }
}

function createDefaultSummarizer(): Summarizer {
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
      summary: summary || 'Conversation summary',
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
