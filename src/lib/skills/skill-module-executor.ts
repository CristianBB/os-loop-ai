import type {
  SkillModuleExecutionResult,
  SkillExecutionDefinition,
  SkillHostRun,
  LlmProvider,
  UUIDv7,
  IsoDateString,
  RuntimeEventType,
  RuntimeEventOf,
} from '@/types';
import type { SkillManifest } from '@/types/skill-manifest';
import type { SkillWorkspaceOperations } from '@/types/skill-workspace-operations';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { OAuthTokenStore, OAuthFlowInitiator } from './host/host-oauth-capability';
import type { WasmModuleCache } from './host/host-wasm-capability';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import { compileSkillModule } from './sandbox/skill-compiler';
import { createSkillSandbox } from './sandbox/skill-sandbox';
import { createHostCapabilities } from './host';
import { normalizeArgsToSchema } from './skill-args-normalizer';
import { isSkillSignal } from './execution-signals';

/**
 * Default SkillHostRun for skills executed outside flow/agentic workspace-run
 * context (e.g. via skill_execute from chat). Provides functional no-op
 * implementations so that skills calling host.run.reportStep() etc. don't crash.
 */
function createDefaultHostRun(): SkillHostRun {
  let stepCount = 0;
  return {
    async pause() { /* no-op outside workspace run */ },
    async requestInput() { return {}; },
    async checkpoint() { /* no-op outside workspace run */ },
    reportStep(_label: string, _role?: string) { stepCount++; },
    getStepCount() { return stepCount; },
    getStepBudget() { return null; },
  };
}

export interface SkillModuleExecutorDeps {
  toolRegistry: ToolRegistry;
  eventBus: RuntimeEventBus;
  llmProvider: LlmProvider;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  resolveBindingFn: (bindingName: string) => Promise<string>;
  storageFns: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<void>;
    delete: (key: string) => Promise<void>;
    list: (prefix: string) => Promise<string[]>;
  };
  oauthTokenStore: OAuthTokenStore;
  oauthFlowInitiator: OAuthFlowInitiator;
  wasmModuleCache: WasmModuleCache;
  wasmFetchFn: (url: string) => Promise<Response>;
  fetchFn: typeof fetch;
  workspaceService?: SkillWorkspaceOperations;
  workspaceId?: UUIDv7;
  /** Bridge HTTP client — present when bridge is connected. */
  bridgeClient?: BridgeHttpClient;
  /** Workspace run lifecycle service — enables bridge job tracking for executeCommand/installTool. */
  lifecycleService?: WorkspaceRunLifecycleService;
  /** Run lifecycle API injected by flow/agentic engines — passed through to host capabilities. */
  _hostRunOverride?: SkillHostRun;
}

export interface SkillModulePackage {
  manifest: Partial<SkillManifest>;
  moduleSource: string;
  compiledModule: string | null;
  skillName: string;
}

function makeEvent<T extends RuntimeEventType>(
  deps: SkillModuleExecutorDeps,
  runId: UUIDv7,
  type: T,
  payload: RuntimeEventOf<T>['payload'],
): RuntimeEventOf<T> {
  return {
    eventId: deps.idGen(),
    runId,
    timestamp: deps.tsGen(),
    type,
    payload,
  } as RuntimeEventOf<T>;
}

/**
 * Executes a skill module in a sandboxed environment with full host capabilities.
 *
 * Flow:
 * 1. Compile TS → JS if no compiledModule cached
 * 2. Create host capabilities (LLM, vault, network, storage, events, tools, oauth, wasm, log)
 * 3. Create sandbox with controlled globals
 * 4. Execute module's `execute(args, host)` function
 * 5. Dispose sandbox
 * 6. Return structured result
 */
export async function executeSkillModule(
  deps: SkillModuleExecutorDeps,
  definition: SkillExecutionDefinition,
  pkg: SkillModulePackage,
): Promise<SkillModuleExecutionResult> {
  const start = performance.now();
  let llmCallCount = 0;
  let toolCallCount = 0;

  // Emit sandbox started
  deps.eventBus.emit(
    makeEvent(deps, definition.runId, 'skill.sandbox.started', {
      skillId: definition.skillId,
      skillName: pkg.skillName,
      isolation: pkg.manifest.sandbox?.isolation ?? 'standard',
    }),
  );

  deps.eventBus.emit(
    makeEvent(deps, definition.runId, 'skill.started', {
      skillId: definition.skillId,
      skillName: pkg.skillName,
    }),
  );

  // Guard: skills with workspaceSupport 'required' must have an active workspace
  if (pkg.manifest.workspaceSupport === 'required' && !deps.workspaceId) {
    const errorMsg = `Skill "${pkg.skillName}" requires an active workspace but none is bound. Create a workspace first.`;
    deps.eventBus.emit(
      makeEvent(deps, definition.runId, 'skill.failed', {
        skillId: definition.skillId,
        error: errorMsg,
        duration: performance.now() - start,
      }),
    );
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: errorMsg,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  try {
    // Step 1: Compile if needed
    let compiledJs = pkg.compiledModule;
    if (!compiledJs) {
      const compilation = compileSkillModule(pkg.moduleSource);
      if (!compilation.success) {
        const errorMsg = `Module compilation failed: ${compilation.errors.join('; ')}`;
        deps.eventBus.emit(
          makeEvent(deps, definition.runId, 'skill.sandbox.failed', {
            skillId: definition.skillId,
            error: errorMsg,
          }),
        );
        return {
          executionId: definition.executionId,
          skillId: definition.skillId,
          status: 'failed',
          result: null,
          error: errorMsg,
          totalDuration: performance.now() - start,
          llmCallCount: 0,
          toolCallCount: 0,
        };
      }
      compiledJs = compilation.compiledJs;
    }

    // Step 2: Create host capabilities
    const hostCapabilities = createHostCapabilities({
      llmProvider: deps.llmProvider,
      eventBus: deps.eventBus,
      toolRegistry: deps.toolRegistry,
      manifest: pkg.manifest,
      skillId: definition.skillId,
      skillName: pkg.skillName,
      executionId: definition.executionId,
      runId: definition.runId,
      idGen: deps.idGen,
      tsGen: deps.tsGen,
      resolveBindingFn: deps.resolveBindingFn,
      storageFns: deps.storageFns,
      oauthTokenStore: deps.oauthTokenStore,
      oauthFlowInitiator: deps.oauthFlowInitiator,
      wasmModuleCache: deps.wasmModuleCache,
      wasmFetchFn: deps.wasmFetchFn,
      fetchFn: deps.fetchFn,
      workspaceService: deps.workspaceService,
      workspaceId: deps.workspaceId,
      bridgeClient: deps.bridgeClient,
      lifecycleService: deps.lifecycleService,
      onLlmCall: () => { llmCallCount++; },
      onToolCall: () => { toolCallCount++; },
      hostRun: deps._hostRunOverride ?? createDefaultHostRun(),
    });

    // Step 3: Create sandbox
    const sandbox = createSkillSandbox({
      hostCapabilities,
      manifest: pkg.manifest,
      compiledModule: compiledJs,
      timeout: definition.timeout,
    });

    // Step 4: Execute (normalize args to match the declared inputSchema)
    const normalizedArgs = normalizeArgsToSchema(definition.args, pkg.manifest.inputSchema);
    let result: unknown;
    try {
      result = await sandbox.execute(normalizedArgs);
    } finally {
      // Step 5: Always dispose
      sandbox.dispose();
    }

    // Step 6: Return result
    const duration = performance.now() - start;
    deps.eventBus.emit(
      makeEvent(deps, definition.runId, 'skill.completed', {
        skillId: definition.skillId,
        result,
        duration,
      }),
    );

    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'completed',
      result,
      error: null,
      totalDuration: duration,
      llmCallCount,
      toolCallCount,
    };
  } catch (err) {
    // Re-throw skill execution signals so calling engines (flow/agentic) can handle them
    if (isSkillSignal(err)) {
      throw err;
    }

    const duration = performance.now() - start;
    const errorMsg = err instanceof Error ? err.message : String(err);

    if (errorMsg.includes('timeout')) {
      deps.eventBus.emit(
        makeEvent(deps, definition.runId, 'skill.failed', {
          skillId: definition.skillId,
          error: errorMsg,
          duration,
        }),
      );
      return {
        executionId: definition.executionId,
        skillId: definition.skillId,
        status: 'timeout',
        result: null,
        error: errorMsg,
        totalDuration: duration,
        llmCallCount,
        toolCallCount,
      };
    }

    deps.eventBus.emit(
      makeEvent(deps, definition.runId, 'skill.failed', {
        skillId: definition.skillId,
        error: errorMsg,
        duration,
      }),
    );

    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: errorMsg,
      totalDuration: duration,
      llmCallCount,
      toolCallCount,
    };
  }
}
