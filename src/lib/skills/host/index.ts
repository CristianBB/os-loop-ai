import type { SkillHostCapabilities, SkillHostRun, LlmProvider, UUIDv7, IsoDateString, FileSystemCapabilityProvider } from '@/types';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { SkillManifest } from '@/types/skill-manifest';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { OAuthTokenStore, OAuthFlowInitiator } from './host-oauth-capability';
import type { WasmModuleCache } from './host-wasm-capability';

import { createHostLlm } from './host-llm-capability';
import { createHostVault } from './host-vault-capability';
import { createHostNetwork } from './host-network-capability';
import { createHostStorage } from './host-storage-capability';
import { createHostEvents } from './host-events-capability';
import { createHostTools } from './host-tools-capability';
import { createHostOAuth } from './host-oauth-capability';
import { createHostWasm } from './host-wasm-capability';
import { createHostLog } from './host-log-capability';
import { createHostFilesystem } from './host-filesystem-capability';
import { createHostWorkspace } from './host-workspace-capability';
import { createHostBridge } from './host-bridge-capability';

export interface HostCapabilityFactoryDeps {
  llmProvider: LlmProvider;
  eventBus: RuntimeEventBus;
  toolRegistry: ToolRegistry;
  manifest: Partial<SkillManifest>;
  skillId: UUIDv7;
  skillName: string;
  executionId: UUIDv7;
  runId: UUIDv7;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  // Vault
  resolveBindingFn: (bindingName: string) => Promise<string>;
  // Storage
  storageFns: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<void>;
    delete: (key: string) => Promise<void>;
    list: (prefix: string) => Promise<string[]>;
  };
  // OAuth
  oauthTokenStore: OAuthTokenStore;
  oauthFlowInitiator: OAuthFlowInitiator;
  // WASM
  wasmModuleCache: WasmModuleCache;
  wasmFetchFn: (url: string) => Promise<Response>;
  // Network
  fetchFn: typeof fetch;
  // Filesystem (optional)
  filesystemProvider?: FileSystemCapabilityProvider;
  // Workspace (optional — present when an active workspace is bound)
  workspaceService?: SkillWorkspaceOperations;
  workspaceId?: UUIDv7;
  // Bridge (optional — present when bridge is connected)
  bridgeClient?: BridgeHttpClient;
  lifecycleService?: WorkspaceRunLifecycleService;
  // Counters
  onLlmCall: () => void;
  onToolCall: () => void;
  // Run lifecycle API (present for flow/agentic skills)
  hostRun?: SkillHostRun;
}

export function createHostCapabilities(deps: HostCapabilityFactoryDeps): SkillHostCapabilities {
  return {
    llm: createHostLlm({
      llmProvider: deps.llmProvider,
      declaredUsage: deps.manifest.llmUsage ?? [],
      eventBus: deps.eventBus,
      runId: deps.runId,
      skillId: deps.skillId,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
      onLlmCall: deps.onLlmCall,
    }),
    vault: createHostVault({
      declaredBindings: deps.manifest.requiredBindings ?? [],
      resolveBindingFn: deps.resolveBindingFn,
    }),
    network: createHostNetwork({
      networkRules: deps.manifest.sandbox?.networkRules ?? [],
      fetchFn: deps.fetchFn,
    }),
    storage: createHostStorage({
      skillId: deps.skillId,
      getFn: deps.storageFns.get,
      setFn: deps.storageFns.set,
      deleteFn: deps.storageFns.delete,
      listFn: deps.storageFns.list,
    }),
    events: createHostEvents({
      eventBus: deps.eventBus,
      skillId: deps.skillId,
      runId: deps.runId,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    }),
    tools: createHostTools({
      toolRegistry: deps.toolRegistry,
      eventBus: deps.eventBus,
      skillId: deps.skillId,
      skillName: deps.skillName,
      runId: deps.runId,
      executionId: deps.executionId,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
      onToolCall: deps.onToolCall,
    }),
    oauth: createHostOAuth({
      declaredOAuth: deps.manifest.oauth ?? [],
      tokenStore: deps.oauthTokenStore,
      flowInitiator: deps.oauthFlowInitiator,
      fetchFn: deps.fetchFn,
      resolveBindingFn: deps.resolveBindingFn,
      eventBus: deps.eventBus,
      skillId: deps.skillId,
      runId: deps.runId,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
    }),
    wasm: createHostWasm({
      declaredWasm: deps.manifest.wasm ?? [],
      moduleCache: deps.wasmModuleCache,
      fetchFn: deps.wasmFetchFn,
    }),
    log: createHostLog({ skillId: deps.skillId }),
    ...(deps.filesystemProvider
      ? {
          filesystem: createHostFilesystem({
            skillId: deps.skillId,
            provider: deps.filesystemProvider,
          }),
        }
      : {}),
    ...(deps.workspaceService && deps.workspaceId
      ? {
          workspace: createHostWorkspace({
            service: deps.workspaceService,
            workspaceId: deps.workspaceId,
            skillId: deps.skillId,
            runId: deps.runId,
          }),
        }
      : {}),
    ...(deps.lifecycleService
      ? {
          bridge: createHostBridge({
            bridgeClient: deps.bridgeClient,
            lifecycleService: deps.lifecycleService,
            runId: deps.runId,
            skillId: deps.skillId,
            generateRequestId: () => deps.idGen(),
          }),
        }
      : {}),
    ...(deps.hostRun ? { run: deps.hostRun } : {}),
    skillId: deps.skillId,
    executionId: deps.executionId,
    runId: deps.runId,
  };
}

export { createHostLlm } from './host-llm-capability';
export { createHostVault } from './host-vault-capability';
export { createHostNetwork } from './host-network-capability';
export { createHostStorage } from './host-storage-capability';
export { createHostEvents } from './host-events-capability';
export { createHostTools } from './host-tools-capability';
export { createHostOAuth } from './host-oauth-capability';
export { createHostWasm } from './host-wasm-capability';
export { createHostLog } from './host-log-capability';
export { createHostFilesystem } from './host-filesystem-capability';
export { createHostWorkspace } from './host-workspace-capability';
export { createHostBridge } from './host-bridge-capability';
export type { OAuthTokenStore, OAuthFlowInitiator } from './host-oauth-capability';
export type { WasmModuleCache } from './host-wasm-capability';
export { BridgeNotAvailableError } from './host-bridge-capability';
