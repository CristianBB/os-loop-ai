'use client';

import { useEffect, useMemo } from 'react';
import { getDatabase } from '@/lib/db/database';
import {
  DexieConversationSessionRepository,
  DexieConversationMessageRepository,
  DexieCheckpointSummaryRepository,
} from '@/lib/db/repositories/conversation.repository';
import { DexieAgentDocumentRepository } from '@/lib/db/repositories/agent-document.repository';
import { DexieMemoryEntryRepository } from '@/lib/db/repositories/memory.repository';
import {
  DexieAgentRunRepository,
  DexieAgentRunStepRepository,
  DexieRuntimeEventLogRepository,
} from '@/lib/db/repositories/runtime.repository';
import {
  DexieSkillPackageRepository,
} from '@/lib/db/repositories/skill.repository';
import {
  DexieInstalledSkillRepository,
  DexieSkillUpdateRecordRepository,
  DexieMarketplaceCachedMetaRepository,
  DexieMarketplaceSkillEmbeddingCacheRepository,
} from '@/lib/db/repositories/marketplace.repository';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createSkillRegistry } from '@/lib/skills/skill-registry';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createOfficialGitHubMarketplaceAdapter } from '@/lib/marketplace/github/official-github-marketplace-adapter';
import {
  DexieRepositorySourceRepository,
} from '@/lib/db/repositories/marketplace.repository';
import {
  DexieSecretRecordRepository,
  DexieCredentialBindingRepository,
} from '@/lib/db/repositories/vault.repository';
import { DexieOAuthTokenRepository } from '@/lib/db/repositories/oauth-token.repository';
import {
  DexieApprovalRequestRepository,
  DexieApprovalDecisionRepository,
} from '@/lib/db/repositories/approval.repository';
import { DexieSkillDefinitionRepository } from '@/lib/db/repositories/skill-definition.repository';
import { DexieSkillVersionRepository } from '@/lib/db/repositories/skill-version.repository';
import { DexieSkillInstanceRepository } from '@/lib/db/repositories/skill-instance.repository';
import { DexieSecretBindingRepository } from '@/lib/db/repositories/secret-binding.repository';
import { DexieAgentChangeLogRepository } from '@/lib/db/repositories/change-log.repository';
import { DexieRunCheckpointRepository } from '@/lib/db/repositories/run-checkpoint.repository';
import { DexieTransactionRunner } from '@/lib/db/transaction-runner';
import { createRunRuntimeManager } from '@/lib/runtime/run-runtime-manager';
import { RunRuntimeManagerContext } from '@/stores/run-runtime-manager-context';
import { createChatStore } from '@/stores/chat-store';
import { ChatStoreContext, EventBusContext } from '@/stores/chat-store-context';
import { createSkillStore } from '@/stores/skill-store';
import { SkillStoreContext } from '@/stores/skill-store-context';
import { createSettingsStore } from '@/stores/settings-store';
import { loadSettings, updateSettings } from '@/lib/settings/settings-service';
import { SettingsStoreContext } from '@/stores/settings-store-context';
import { createApprovalStore } from '@/stores/approval-store';
import { ApprovalStoreContext } from '@/stores/approval-store-context';
import { createMemoryStore } from '@/stores/memory-store';
import { MemoryStoreContext } from '@/stores/memory-store-context';
import { createVaultStore } from '@/stores/vault-store';
import { VaultStoreContext } from '@/stores/vault-store-context';
import { decryptSecret } from '@/lib/vault/vault-management-service';
import { createAgentDocumentStore } from '@/stores/agent-document-store';
import { AgentDocumentStoreContext } from '@/stores/agent-document-store-context';
import { useRuntimeEvents } from '@/hooks/use-runtime-events';
import { useRunReattachment } from '@/hooks/use-run-reattachment';
import { createChatRuntimeRunner } from '@/lib/runtime/chat-runtime-runner';
import { resolveLlmProvider } from '@/lib/runtime/resolve-llm-provider';
import { loadAgentStateBundle } from '@/lib/agent/services/agent-state-bundle';
import { BrowserTransformersEmbeddingProvider } from '@/lib/memory/browser-transformers-embedding-provider';
import {
  DexieScheduledTaskRepository,
  DexieScheduledRunRepository,
} from '@/lib/db/repositories/scheduler.repository';
import { createSchedulerStore } from '@/stores/scheduler-store';
import { SchedulerStoreContext } from '@/stores/scheduler-store-context';
import { createSkillWorkspaceStore } from '@/stores/skill-workspace-store';
import { SkillWorkspaceStoreContext } from '@/stores/skill-workspace-store-context';
import { SkillWorkspaceService } from '@/lib/skill-workspace/skill-workspace-service';
import { createSchedulerRuntimeRunner } from '@/lib/scheduler/engine/scheduler-runtime-runner';
import { createObservabilityStore } from '@/stores/observability-store';
import { ObservabilityStoreContext } from '@/stores/observability-store-context';
import { createOnboardingStore } from '@/stores/onboarding-store';
import { OnboardingStoreContext } from '@/stores/onboarding-store-context';
import { recoverOrphanedState } from '@/lib/conversations/recovery-service';
import { resumeRun, resumeRunFromCheckpoint } from '@/lib/runtime/run-resume-service';
import { createCheckpointGarbageCollector } from '@/lib/runtime/checkpoint-garbage-collector';
import { createPageUnloadHandler } from '@/lib/runtime/page-unload-handler';
import { recoverOrphanedWorkspaceRuns } from '@/lib/workspace-run/workspace-run-recovery';
import { createWakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import {
  DexieMcpServerConfigRepository,
  DexieMcpCapabilityCacheRepository,
} from '@/lib/db/repositories';
import { DexieFilesystemHandleRepository } from '@/lib/db/repositories/filesystem-handle.repository';
import { DexieMcpServerExposureConfigRepository } from '@/lib/db/repositories/mcp-server-exposure-config.repository';
import { createMcpRegistry } from '@/lib/mcp/registry/mcp-registry';
import { createMcpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import { createTransport as createMcpTransport } from '@/lib/mcp/connection-manager/mcp-transport-factory';
import { createMcpStore } from '@/stores/mcp-store';
import { McpStoreContext } from '@/stores/mcp-store-context';
import { createLocalMcpServerStore } from '@/stores/local-mcp-server-store';
import { LocalMcpServerStoreContext } from '@/stores/local-mcp-server-store-context';
import { createFilesystemStore } from '@/stores/filesystem-store';
import { FilesystemStoreContext } from '@/stores/filesystem-store-context';
import { createWakeLockStore } from '@/stores/wake-lock-store';
import { WakeLockStoreContext } from '@/stores/wake-lock-store-context';
import { createLocalMcpServer, createBroadcastChannelTransport, createCapabilityFirewall } from '@/lib/mcp-server';
import type { BridgeClientInfo, BridgePlatform } from '@/lib/bridge/contracts';
import { getDefaultBridgeConfig } from '@/lib/bridge/config/bridge-config';
import {
  checkBridgeHealth,
  createBridgeSessionManager,
  createBridgeHttpClient,
  createBridgeEventSource,
  createBridgeEventRelay,
  ensureBridgeServer,
} from '@/lib/bridge';
import { getGlobalExecutionSecretTracker } from '@/lib/secrets';
import { parseBrowserPlatform } from '@/lib/skills/skill-platform-service';
import { createBridgeStore } from '@/stores/bridge-store';
import { BridgeStoreContext } from '@/stores/bridge-store-context';
import { createCommandWhitelistStore } from '@/stores/command-whitelist-store';
import { CommandWhitelistStoreContext } from '@/stores/command-whitelist-store-context';
import { DexieCommandWhitelistRepository } from '@/lib/db/repositories/command-whitelist.repository';
import { DexieInboxItemStateRepository } from '@/lib/db/repositories/inbox-item-state.repository';
import { DexieSkillWorkspaceRepository } from '@/lib/db/repositories/skill-workspace.repository';
import { DexieSkillWorkspaceArtifactRepository } from '@/lib/db/repositories/skill-workspace-artifact.repository';
import { DexieSkillWorkspaceApprovalRefRepository } from '@/lib/db/repositories/skill-workspace-approval-ref.repository';
import {
  DexieWorkspaceRunRepository,
  DexieUserInputRequestRepository,
  DexieBridgeJobRefRepository,
  DexieWorkspaceRunCheckpointRepository,
  DexieWorkspaceRunEventRepository,
} from '@/lib/db/repositories/workspace-run.repository';
import { createWorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import { createWorkspaceRunReconciler, type BridgeJobClient } from '@/lib/workspace-run/workspace-run-reconciler';
import { createInboxStore } from '@/stores/inbox-store';
import { InboxStoreContext } from '@/stores/inbox-store-context';
import { createWorkspaceRunStore } from '@/stores/workspace-run-store';
import { WorkspaceRunStoreContext } from '@/stores/workspace-run-store-context';
import type { McpClient } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { UUIDv7, IsoDateString } from '@/types';

function generateId(): UUIDv7 {
  return crypto.randomUUID() as UUIDv7;
}

function generateTimestamp(): IsoDateString {
  return new Date().toISOString() as IsoDateString;
}

const DEFAULT_AGENT_ID = '00000000-0000-7000-8000-000000000001' as UUIDv7;

function detectBridgePlatform(): BridgePlatform | null {
  if (typeof navigator === 'undefined') return null;

  const platformFingerprint = [
    navigator.userAgentData?.platform,
    navigator.platform,
    navigator.userAgent,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (platformFingerprint.includes('mac')) return 'macos';
  if (platformFingerprint.includes('win')) return 'windows';
  if (platformFingerprint.includes('linux') || platformFingerprint.includes('x11')) return 'linux';
  return null;
}

function getBridgeClientInfo(): BridgeClientInfo {
  return {
    app: 'osloop-web',
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev',
    origin: window.location.origin,
    userAgent: navigator.userAgent,
  };
}

function createSdkMcpClient(name: string): McpClient {
  // Lazy-load the MCP SDK Client to support tree-shaking
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const client = new Client({ name, version: '1.0.0' });
  return {
    async connect(transport) { await client.connect(transport); },
    async close() { await client.close(); },
    async listTools() { return client.listTools(); },
    async listResources() { return client.listResources(); },
    async listPrompts() { return client.listPrompts(); },
    async callTool(params) { return client.callTool(params); },
  };
}

function RuntimeEventConnector() {
  useRuntimeEvents();
  useRunReattachment();
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const stores = useMemo(() => {
    const db = getDatabase();

    const sessionRepo = new DexieConversationSessionRepository(db.conversationSessions);
    const messageRepo = new DexieConversationMessageRepository(db.conversationMessages);
    const checkpointRepo = new DexieCheckpointSummaryRepository(db.checkpointSummaries);
    const agentDocumentRepo = new DexieAgentDocumentRepository(db.agentDocuments);
    const memoryRepo = new DexieMemoryEntryRepository(db.memoryEntries);
    const runRepo = new DexieAgentRunRepository(db.agentRuns);
    const runStepRepo = new DexieAgentRunStepRepository(db.agentRunSteps);
    const eventLogRepo = new DexieRuntimeEventLogRepository(db.runtimeEventLogs);

    const packageRepo = new DexieSkillPackageRepository(db.skillPackages);
    const installedSkillRepo = new DexieInstalledSkillRepository(db.installedSkillRecords);
    const updateRecordRepo = new DexieSkillUpdateRecordRepository(db.skillUpdateRecords);
    const cachedMetaRepo = new DexieMarketplaceCachedMetaRepository(db.marketplaceCachedMeta);
    const embeddingCacheRepo = new DexieMarketplaceSkillEmbeddingCacheRepository(db.marketplaceSkillEmbeddings);

    const secretRepo = new DexieSecretRecordRepository(db.secretRecords);
    const bindingRepo = new DexieCredentialBindingRepository(db.credentialBindings);
    const oauthTokenRepo = new DexieOAuthTokenRepository(db.oauthTokens);
    const approvalRequestRepo = new DexieApprovalRequestRepository(db.approvalRequests);
    const approvalDecisionRepo = new DexieApprovalDecisionRepository(db.approvalDecisions);
    const changeLogRepo = new DexieAgentChangeLogRepository(db.agentChangeLogs);

    const bus = createRuntimeEventBus({
      idGen: generateId,
      tsGen: generateTimestamp,
      eventLogRepo,
    });

    const embeddingProvider = new BrowserTransformersEmbeddingProvider();
    const skillRegistry = createSkillRegistry();
    const toolRegistry = createToolRegistry();
    const repositoryAdapter = createOfficialGitHubMarketplaceAdapter();
    const repositorySourceRepo = new DexieRepositorySourceRepository(db.repositorySources);
    const runCheckpointRepo = new DexieRunCheckpointRepository(db.runCheckpoints);

    const definitionRepo = new DexieSkillDefinitionRepository(db.skillDefinitions);
    const versionRepo = new DexieSkillVersionRepository(db.skillVersions);
    const instanceRepo = new DexieSkillInstanceRepository(db.skillInstances);
    const secretBindingRepo = new DexieSecretBindingRepository(db.secretBindings);
    const transactionRunner = new DexieTransactionRunner(db);

    const wakeLockManager = createWakeLockManager({
      eventBus: bus,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    // MCP infrastructure
    const mcpServerConfigRepo = new DexieMcpServerConfigRepository(db.mcpServerConfigs);
    const mcpCapabilityCacheRepo = new DexieMcpCapabilityCacheRepository(db.mcpCapabilityCache);
    const mcpRegistry = createMcpRegistry({
      serverConfigRepo: mcpServerConfigRepo,
      capabilityCacheRepo: mcpCapabilityCacheRepo,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const mcpConnectionManager = createMcpConnectionManager({
      registry: mcpRegistry,
      capabilityCacheRepo: mcpCapabilityCacheRepo,
      eventBus: bus,
      resolveCredential: async (bindingId) => {
        const binding = await bindingRepo.get(bindingId);
        if (!binding) return null;
        try {
          return await decryptSecret(binding.secretId, secretRepo);
        } catch {
          return null;
        }
      },
      createClient: createSdkMcpClient,
      createTransport: (config, resolvedHeaders) =>
        createMcpTransport(config, { resolvedHeaders }),
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    // Filesystem handle repo
    const filesystemHandleRepo = new DexieFilesystemHandleRepository(db.filesystemHandles);

    // Scheduler repos (declared early for runtimeRunner dependency)
    const scheduledTaskRepo = new DexieScheduledTaskRepository(db.scheduledTasks);
    const scheduledRunRepo = new DexieScheduledRunRepository(db.scheduledRuns);

    // Skill workspace repos
    const skillWorkspaceRepo = new DexieSkillWorkspaceRepository(db.skillWorkspaces);
    const skillWorkspaceArtifactRepo = new DexieSkillWorkspaceArtifactRepository(db.skillWorkspaceArtifacts);
    const skillWorkspaceApprovalRefRepo = new DexieSkillWorkspaceApprovalRefRepository(db.skillWorkspaceApprovalRefs);

    // Workspace run repos
    const workspaceRunRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    const userInputRequestRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    const bridgeJobRefRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    const workspaceRunCheckpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    const workspaceRunEventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);

    // Local MCP server infrastructure
    const exposureConfigRepo = new DexieMcpServerExposureConfigRepository(db.mcpServerExposureConfigs);
    const localMcpTransport = createBroadcastChannelTransport('osloop-mcp-server');
    const localFirewall = createCapabilityFirewall({
      allowedTools: new Set<string>(),
      allowedResources: new Set<string>(),
    });
    const localMcpServer = createLocalMcpServer({
      transport: localMcpTransport,
      firewall: localFirewall,
      eventBus: bus,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    // Settings + bridge store must be created before runtimeRunner so the
    // runtime can read live bridge state via deps.bridgeStore.
    const settings = createSettingsStore({
      agentDocumentRepo,
      secretRepo,
      bindingRepo,
      db,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const settingsServiceDeps = {
      agentDocumentRepo,
      idGen: generateId,
      tsGen: generateTimestamp,
    };

    const bridgeStore = createBridgeStore({
      checkBridgeHealth: (port) => checkBridgeHealth(port),
      getConfiguredPort: () => settings.getState().settings?.bridgePort ?? getDefaultBridgeConfig().configuredPort,
      createSessionManager: (port, callbacks) =>
        createBridgeSessionManager({
          port,
          generateNonce: () => crypto.randomUUID(),
          getClientInfo: getBridgeClientInfo,
          onStateChange: callbacks?.onStateChange,
        }),
      createHttpClient: (baseUrl, getToken) =>
        createBridgeHttpClient({ baseUrl, getToken }),
      createEventSource: (wsUrl, callbacks) =>
        createBridgeEventSource({
          wsUrl,
          onDisconnect: callbacks?.onDisconnect,
          onReconnected: () => workspaceRunReconciler.reconcile().catch(() => {}),
          reconnect: { enabled: true, maxRetries: 5, baseDelayMs: 1000 },
        }),
      createEventRelay: (eventSource) =>
        createBridgeEventRelay({
          eventSource,
          runtimeEventBus: bus,
          idGen: generateId,
          tsGen: generateTimestamp,
          executionSecretTracker: getGlobalExecutionSecretTracker(),
        }),
      detectPlatform: detectBridgePlatform,
      loadManagementState: async () => {
        const current = settings.getState().settings ?? await loadSettings(settingsServiceDeps);
        return {
          configuredPort: current.bridgePort,
          bridgeConfiguredByUser: current.bridgeConfiguredByUser,
          autoReconnectEnabled: current.bridgeAutoReconnect,
        };
      },
      persistManagementState: async (state) => {
        const updated = await updateSettings(settingsServiceDeps, {
          bridgePort: state.configuredPort,
          bridgeConfiguredByUser: state.bridgeConfiguredByUser,
          bridgeAutoReconnect: state.autoReconnectEnabled,
        });
        await settings.getState().loadSettings();
        return {
          configuredPort: updated.bridgePort,
          bridgeConfiguredByUser: updated.bridgeConfiguredByUser,
          autoReconnectEnabled: updated.bridgeAutoReconnect,
        };
      },
      ensureServer: () => ensureBridgeServer(crypto.randomUUID()),
    });

    const inboxItemStateRepo = new DexieInboxItemStateRepository(db.inboxItemStates);
    const commandWhitelistRepo = new DexieCommandWhitelistRepository(db.commandWhitelistEntries);
    const commandWhitelistStore = createCommandWhitelistStore({
      commandWhitelistRepo,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const runtimeRunner = createChatRuntimeRunner({
      agentId: DEFAULT_AGENT_ID,
      eventBus: bus,
      agentDocumentRepo,
      runRepo,
      runStepRepo,
      sessionRepo,
      messageRepo,
      checkpointRepo,
      memoryRepo,
      packageRepo,
      installedSkillRepo,
      updateRecordRepo,
      cachedMetaRepo,
      embeddingCacheRepo,
      repositorySourceRepo,
      repositoryAdapter,
      embeddingProvider,
      approvalRequestRepo,
      approvalDecisionRepo,
      changeLogRepo,
      secretRepo,
      bindingRepo,
      oauthTokenRepo,
      runCheckpointRepo,
      definitionRepo,
      versionRepo,
      instanceRepo,
      secretBindingRepo,
      wakeLockManager,
      mcpConnectionManager,
      mcpRegistry,
      filesystemHandleRepo,
      exposureConfigRepo,
      scheduledTaskRepo,
      skillWorkspaceRepo,
      skillWorkspaceArtifactRepo,
      skillWorkspaceApprovalRefRepo,
      workspaceRunRepo,
      userInputRequestRepo,
      bridgeJobRefRepo,
      workspaceRunCheckpointRepo,
      workspaceRunEventRepo,
      bridgeStore,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const runRuntimeManager = createRunRuntimeManager({
      runtimeRunner,
      eventBus: bus,
      runRepo,
      checkpointRepo: runCheckpointRepo,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const checkpointGc = createCheckpointGarbageCollector({
      runRepo,
      checkpointRepo: runCheckpointRepo,
      tsGen: generateTimestamp,
    });

    const pageUnloadHandler = createPageUnloadHandler({
      runManager: runRuntimeManager,
      runRepo,
      tsGen: generateTimestamp,
    });

    const chat = createChatStore({
      sessionRepo,
      messageRepo,
      checkpointRepo,
      eventBus: bus,
      runtimeRunner,
      runRuntimeManager,
      checkpointGc,
      agentId: DEFAULT_AGENT_ID,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const skill = createSkillStore({
      packageRepo,
      installedSkillRepo,
      updateRecordRepo,
      cachedMetaRepo,
      repositorySourceRepo,
      repositoryAdapter,
      skillRegistry,
      toolRegistry,
      eventBus: bus,
      llmProviderResolver: async () => {
        const agentState = await loadAgentStateBundle(agentDocumentRepo);
        return resolveLlmProvider(agentState.settings, secretRepo);
      },
      secretRepo,
      bindingRepo,
      oauthTokenRepo,
      definitionRepo,
      versionRepo,
      instanceRepo,
      secretBindingRepo,
      embeddingProvider,
      platformDeps: {
        getBridgeActivationState: () => bridgeStore.getState().activationState,
        getBridgePlatform: () => bridgeStore.getState().bridgeHealth?.os.platform ?? null,
        getBrowserPlatform: () => parseBrowserPlatform(navigator.userAgent, navigator.platform),
        getBridgeCapabilities: () => bridgeStore.getState().capabilities,
      },
      idGen: generateId,
      tsGen: generateTimestamp,
      transactionRunner,
    });

    const approval = createApprovalStore({
      approvalRequestRepo,
      approvalDecisionRepo,
      runRepo,
      checkpointRepo: runCheckpointRepo,
      runRuntimeManager,
      eventBus: bus,
      addCommandToWhitelist: (command, source) => commandWhitelistStore.getState().addCommand(command, source),
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const schedulerRunner = createSchedulerRuntimeRunner({
      agentId: DEFAULT_AGENT_ID,
      eventBus: bus,
      agentDocumentRepo,
      runRepo,
      runStepRepo,
      sessionRepo,
      messageRepo,
      checkpointRepo,
      memoryRepo,
      packageRepo,
      installedSkillRepo,
      updateRecordRepo,
      cachedMetaRepo,
      embeddingCacheRepo,
      repositorySourceRepo,
      repositoryAdapter,
      scheduledRunRepo,
      embeddingProvider,
      approvalRequestRepo,
      approvalDecisionRepo,
      changeLogRepo,
      secretRepo,
      definitionRepo,
      versionRepo,
      instanceRepo,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const scheduler = createSchedulerStore({
      taskRepo: scheduledTaskRepo,
      runRepo: scheduledRunRepo,
      executeScheduledRun: schedulerRunner,
      eventBus: bus,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const skillWorkspaceServiceInstance = new SkillWorkspaceService(
      skillWorkspaceRepo,
      skillWorkspaceArtifactRepo,
      skillWorkspaceApprovalRefRepo,
    );
    const skillWorkspaceStoreInstance = createSkillWorkspaceStore({
      workspaceService: skillWorkspaceServiceInstance,
    });

    // Workspace run lifecycle + stores
    const workspaceRunLifecycle = createWorkspaceRunLifecycleService({
      runRepo: workspaceRunRepo,
      checkpointRepo: workspaceRunCheckpointRepo,
      eventRepo: workspaceRunEventRepo,
      inputRepo: userInputRequestRepo,
      bridgeJobRepo: bridgeJobRefRepo,
      workspaceRepo: skillWorkspaceRepo,
      generateId,
      now: generateTimestamp,
    });

    const inboxStoreInstance = createInboxStore({
      approvalRequestRepo,
      userInputRequestRepo,
      workspaceRunRepo,
      inboxItemStateRepo,
      bridgeStore,
      skillSummaries: () => skillRegistry.summaries(),
    });

    const workspaceRunStoreInstance = createWorkspaceRunStore({
      workspaceRepo: skillWorkspaceRepo,
      runRepo: workspaceRunRepo,
      inputRepo: userInputRequestRepo,
      bridgeJobRepo: bridgeJobRefRepo,
      artifactRepo: skillWorkspaceArtifactRepo,
      approvalRefRepo: skillWorkspaceApprovalRefRepo,
      eventRepo: workspaceRunEventRepo,
      checkpointRepo: workspaceRunCheckpointRepo,
      lifecycle: workspaceRunLifecycle,
    });

    // Inject runtime deps into skill store for direct UI-driven skill execution
    skill.getState()._injectRuntimeDeps({
      lifecycleService: workspaceRunLifecycle,
      workspaceService: skillWorkspaceServiceInstance,
      getBridgeClient: () => bridgeStore.getState().getHttpClient?.() ?? undefined,
    });

    // Workspace run reconciler — adapts bridgeStore into BridgeJobClient
    const workspaceRunReconciler = createWorkspaceRunReconciler({
      runRepo: workspaceRunRepo,
      bridgeJobRepo: bridgeJobRefRepo,
      inputRepo: userInputRequestRepo,
      checkpointRepo: workspaceRunCheckpointRepo,
      lifecycle: workspaceRunLifecycle,
      bridgeClient: {
        async getJob(jobId: string) {
          const client = bridgeStore.getState().getHttpClient();
          if (!client) return null;
          try { return await client.getJob(jobId); }
          catch { return null; }
        },
        async listJobs() {
          const client = bridgeStore.getState().getHttpClient();
          if (!client) throw new Error('Bridge unavailable');
          return client.listJobs();
        },
      } satisfies BridgeJobClient,
      now: generateTimestamp,
    });

    const observability = createObservabilityStore({
      runRepo,
      runStepRepo,
      eventLogRepo,
    });

    const onboarding = createOnboardingStore({
      agentDocumentRepo,
      secretRepo,
      bindingRepo,
      sessionRepo,
      messageRepo,
      db,
      embeddingProvider,
      agentId: DEFAULT_AGENT_ID,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const memory = createMemoryStore({ memoryRepo });

    const agentDocument = createAgentDocumentStore({ agentDocumentRepo });

    const vault = createVaultStore({
      secretRepo,
      bindingRepo,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const mcp = createMcpStore({
      registry: mcpRegistry,
      connectionManager: mcpConnectionManager,
      eventBus: bus,
    });

    const localMcpServerStore = createLocalMcpServerStore({
      localMcpServer,
      exposureConfigRepo,
      eventBus: bus,
      idGen: generateId,
      tsGen: generateTimestamp,
    });

    const filesystemStore = createFilesystemStore({
      handleRepo: filesystemHandleRepo,
      eventBus: bus,
    });

    const wakeLockStore = createWakeLockStore({
      wakeLockManager,
      eventBus: bus,
      loadPreference: async () => {
        const agentState = await loadAgentStateBundle(agentDocumentRepo);
        return agentState.settings.wakeLockPreference ?? 'ask_every_time';
      },
      savePreference: async (pref) => {
        settings.getState().updateWakeLockPreference(pref);
      },
    });

    return {
      chatStore: chat,
      skillStore: skill,
      settingsStore: settings,
      approvalStore: approval,
      schedulerStore: scheduler,
      skillWorkspaceStore: skillWorkspaceStoreInstance,
      observabilityStore: observability,
      onboardingStore: onboarding,
      memoryStore: memory,
      agentDocumentStore: agentDocument,
      vaultStore: vault,
      mcpStore: mcp,
      localMcpServerStore,
      filesystemStore,
      wakeLockStore,
      bridgeStore,
      commandWhitelistStore,
      inboxStore: inboxStoreInstance,
      workspaceRunStore: workspaceRunStoreInstance,
      eventBus: bus,
      runRuntimeManager,
      checkpointGc,
      pageUnloadHandler,
      workspaceRunReconciler,
      messageRepo,
      runRepo,
      runCheckpointRepo,
      approvalRequestRepo,
      approvalDecisionRepo,
      wakeLockManager,
      workspaceRunRepo,
      userInputRequestRepo,
      workspaceRunCheckpointRepo,
      workspaceRunLifecycle,
    };
  }, []);

  const {
    chatStore, skillStore, settingsStore, approvalStore,
    schedulerStore, skillWorkspaceStore, observabilityStore, onboardingStore,
    memoryStore, agentDocumentStore, vaultStore,
    mcpStore, localMcpServerStore, filesystemStore, wakeLockStore, bridgeStore, commandWhitelistStore,
    inboxStore, workspaceRunStore,
    eventBus,
    runRuntimeManager, checkpointGc, pageUnloadHandler, workspaceRunReconciler,
    messageRepo, runRepo, runCheckpointRepo,
    approvalRequestRepo, approvalDecisionRepo, wakeLockManager,
    workspaceRunRepo, userInputRequestRepo, workspaceRunCheckpointRepo, workspaceRunLifecycle,
  } = stores;

  // Auto-release wake lock when a run reaches a terminal state
  useEffect(() => {
    const releaseForRun = (event: { runId: UUIDv7 }) => {
      if (wakeLockManager.activeRunId() === event.runId) {
        void wakeLockManager.release(event.runId, 'run_completed');
      }
    };
    const unsubs = [
      eventBus.subscribe('run.completed', releaseForRun),
      eventBus.subscribe('run.failed', releaseForRun),
      eventBus.subscribe('run.cancelled', releaseForRun),
      eventBus.subscribe('run.interrupted', releaseForRun),
    ];
    return () => {
      unsubs.forEach((u) => u());
      wakeLockManager.dispose();
    };
  }, [eventBus, wakeLockManager]);

  // Auto-refresh skill store when the runtime generates, updates, or installs skills
  useEffect(() => {
    const refresh = () => {
      skillStore.getState().loadPackages();
      skillStore.getState().loadFamilies('default');
    };
    const unsubs = [
      eventBus.subscribe('skill.generate.completed', refresh),
      eventBus.subscribe('skill.install.completed', refresh),
      eventBus.subscribe('run.completed', refresh),
    ];
    return () => unsubs.forEach((u) => u());
  }, [eventBus, skillStore]);

  // Auto-refresh inbox when relevant events occur
  useEffect(() => {
    const refreshInbox = () => { inboxStore.getState().loadInbox(); };
    const unsubs = [
      eventBus.subscribe('run.completed', refreshInbox),
      eventBus.subscribe('run.failed', refreshInbox),
      eventBus.subscribe('approval.created', refreshInbox),
      eventBus.subscribe('approval.resolved', refreshInbox),
    ];
    return () => unsubs.forEach((u) => u());
  }, [eventBus, inboxStore]);

  useEffect(() => {
    let loaded = false;
    const runLoaders = () => {
      if (loaded) return;
      loaded = true;
      const resumeDeps = {
        runRepo, approvalRequestRepo, approvalDecisionRepo,
        checkpointRepo: runCheckpointRepo, runRuntimeManager,
        eventBus, idGen: generateId, tsGen: generateTimestamp,
      };
      recoverOrphanedState(
        messageRepo, runRepo, generateTimestamp, runCheckpointRepo, approvalRequestRepo,
        (approvalRequestId) => resumeRun(resumeDeps, approvalRequestId),
        (runId, checkpointId) => resumeRunFromCheckpoint(resumeDeps, runId, checkpointId),
      ).then(async (recoverySummary) => {
        // Map enriched details to InterruptedRunInfo for the store
        if (recoverySummary.interruptedRuns.length > 0) {
          const mappedRuns = recoverySummary.interruptedRuns.map((detail) => ({
            runId: detail.runId,
            sessionId: detail.sessionId,
            classification: detail.classification,
            lastUserMessagePreview: detail.lastUserMessagePreview,
            interruptedAt: detail.interruptedAt,
            toolCallsExecuted: detail.toolCallsExecuted,
          }));
          chatStore.getState().setAllInterruptedRuns(mappedRuns);
          // Do NOT eagerly set interruptedRunInfo here — switchChat reads
          // from interruptedRunsBySession when the user navigates to a session,
          // ensuring the banner only appears for the correct active session.
        }

        // GC stale checkpoints from previously interrupted runs (>24h old)
        await checkpointGc.collectStaleCheckpoints();

        // Recover orphaned workspace runs (running/waiting after page reload)
        await recoverOrphanedWorkspaceRuns({
          runRepo: workspaceRunRepo,
          inputRepo: userInputRequestRepo,
          checkpointRepo: workspaceRunCheckpointRepo,
          lifecycle: workspaceRunLifecycle,
          now: generateTimestamp,
        }).catch(() => {/* non-fatal */});

        chatStore.getState().loadSessions();
        skillStore.getState().loadPackages();
        skillStore.getState().loadInstalledRecords();
        skillStore.getState().loadRepositorySources();
        skillStore.getState().loadFamilies('default');
        settingsStore.getState().loadSettings();
        bridgeStore.getState().initialize();
        commandWhitelistStore.getState().loadEntries();
        approvalStore.getState().loadPendingApprovals();
        schedulerStore.getState().loadTasks();
        schedulerStore.getState().startReconciler();
        // Install page unload handler for last-ditch interrupted state persistence
        pageUnloadHandler.install();

        // Start workspace-run reconciler (periodic bridge job sync + stale run detection)
        workspaceRunReconciler.reconcile().catch(() => {/* ignore initial errors */});
        memoryStore.getState().loadEntries();
        vaultStore.getState().loadSecrets();
        vaultStore.getState().loadBindings();
        agentDocumentStore.getState().loadAll();
        mcpStore.getState().loadServers();
        localMcpServerStore.getState().loadExposure();
        filesystemStore.getState().loadHandles();
        wakeLockStore.getState().loadState();
        inboxStore.getState().loadInbox();
      });
    };

    if (onboardingStore.getState().stage === 'onboarding_complete') {
      runLoaders();
    }

    const unsub = onboardingStore.subscribe((state) => {
      if (state.stage === 'onboarding_complete') {
        runLoaders();
        unsub();
      }
    });

    // Periodic workspace-run reconciliation (every 30s)
    const wsReconcilerInterval = setInterval(() => {
      workspaceRunReconciler.reconcile().catch(() => {/* swallow periodic errors */});
    }, 30_000);

    return () => {
      unsub();
      schedulerStore.getState().stopReconciler();
      pageUnloadHandler.uninstall();
      clearInterval(wsReconcilerInterval);
    };
  }, [chatStore, skillStore, settingsStore, approvalStore, schedulerStore, onboardingStore, memoryStore, agentDocumentStore, vaultStore, mcpStore, localMcpServerStore, filesystemStore, wakeLockStore, commandWhitelistStore, inboxStore, messageRepo, runRepo, runCheckpointRepo, approvalRequestRepo, approvalDecisionRepo, runRuntimeManager, eventBus, workspaceRunReconciler, pageUnloadHandler, workspaceRunRepo, userInputRequestRepo, workspaceRunCheckpointRepo, workspaceRunLifecycle]);

  return (
    <OnboardingStoreContext.Provider value={onboardingStore}>
      <ChatStoreContext.Provider value={chatStore}>
        <SkillStoreContext.Provider value={skillStore}>
          <SettingsStoreContext.Provider value={settingsStore}>
            <ApprovalStoreContext.Provider value={approvalStore}>
              <SchedulerStoreContext.Provider value={schedulerStore}>
              <SkillWorkspaceStoreContext.Provider value={skillWorkspaceStore}>
                <ObservabilityStoreContext.Provider value={observabilityStore}>
                  <MemoryStoreContext.Provider value={memoryStore}>
                    <AgentDocumentStoreContext.Provider value={agentDocumentStore}>
                      <VaultStoreContext.Provider value={vaultStore}>
                        <BridgeStoreContext.Provider value={bridgeStore}>
                          <CommandWhitelistStoreContext.Provider value={commandWhitelistStore}>
                          <McpStoreContext.Provider value={mcpStore}>
                            <LocalMcpServerStoreContext.Provider value={localMcpServerStore}>
                              <FilesystemStoreContext.Provider value={filesystemStore}>
                                <WakeLockStoreContext.Provider value={wakeLockStore}>
                                  <EventBusContext.Provider value={eventBus}>
                                    <InboxStoreContext.Provider value={inboxStore}>
                                      <WorkspaceRunStoreContext.Provider value={workspaceRunStore}>
                                        <RunRuntimeManagerContext.Provider value={runRuntimeManager}>
                                          <RuntimeEventConnector />
                                          {children}
                                        </RunRuntimeManagerContext.Provider>
                                      </WorkspaceRunStoreContext.Provider>
                                    </InboxStoreContext.Provider>
                                  </EventBusContext.Provider>
                                </WakeLockStoreContext.Provider>
                              </FilesystemStoreContext.Provider>
                            </LocalMcpServerStoreContext.Provider>
                          </McpStoreContext.Provider>
                          </CommandWhitelistStoreContext.Provider>
                        </BridgeStoreContext.Provider>
                      </VaultStoreContext.Provider>
                    </AgentDocumentStoreContext.Provider>
                  </MemoryStoreContext.Provider>
                </ObservabilityStoreContext.Provider>
              </SkillWorkspaceStoreContext.Provider>
              </SchedulerStoreContext.Provider>
            </ApprovalStoreContext.Provider>
          </SettingsStoreContext.Provider>
        </SkillStoreContext.Provider>
      </ChatStoreContext.Provider>
    </OnboardingStoreContext.Provider>
  );
}
