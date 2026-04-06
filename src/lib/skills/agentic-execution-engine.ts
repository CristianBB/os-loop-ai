import type { SkillModuleExecutionResult, SkillExecutionDefinition, SkillHostRun, SkillAgenticConfig, UUIDv7 } from '@/types';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { SkillModulePackage } from './skill-module-executor';
import type { ExecutionModeRouterDeps } from './execution-mode-router';
import { executeSkillModule } from './skill-module-executor';
import { SkillPausedSignal, SkillWaitingInputSignal, SkillBudgetExceededSignal, SkillWaitingBridgeJobSignal } from './execution-signals';

/**
 * Runtime-level hard ceiling for agentic step count when the manifest does not
 * declare maxStepsPerRun. Prevents runaway execution even within the sandbox timeout.
 */
export const RUNTIME_MAX_STEPS_CEILING = 1000;

/**
 * Executes an agentic skill: supervised sub-run with step budgets, checkpoints, pause/resume.
 *
 * Agentic skills:
 * - Are runtime-supervised (main runtime remains top-level owner)
 * - Are tied to a WorkspaceRun
 * - Are checkpointed at meaningful boundaries
 * - Are resumable via retryFromCheckpoint
 * - Are bounded by step budgets (hard limit = maxStepsPerRun, soft = defaultStepBudget)
 * - Are inspectable in UI/runtime state
 */
export async function executeAgenticSkill(
  deps: ExecutionModeRouterDeps,
  definition: SkillExecutionDefinition,
  pkg: SkillModulePackage,
): Promise<SkillModuleExecutionResult> {
  const start = performance.now();

  console.info(`[agentic-engine] executeAgenticSkill called for "${pkg.skillName}"`, {
    skillId: definition.skillId,
    executionId: definition.executionId,
    hasLifecycleService: !!deps.lifecycleService,
    hasWorkspaceId: !!deps.workspaceId,
    workspaceId: deps.workspaceId,
    hasWorkspaceService: !!deps.workspaceService,
    manifestExecutionMode: pkg.manifest.executionMode,
    manifestAgenticEnabled: pkg.manifest.agenticConfig?.enabled,
  });

  // The execution router already confirmed executionMode === 'agentic', so we only
  // need the config for budget/step parameters.  Fall back to sensible defaults if
  // the manifest omitted agenticConfig entirely.
  const agenticConfig: SkillAgenticConfig = pkg.manifest.agenticConfig
    ?? definition.agenticConfig
    ?? {
      enabled: true,
      requiresWorkspace: true,
      supportsBackgroundExecution: false,
      supportsRoleBasedExecution: false,
      maxStepsPerRun: null,
      defaultStepBudget: null,
    };

  if (!deps.lifecycleService) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Agentic skill "${pkg.skillName}" requires a lifecycle service but none was provided.`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  const lifecycle = deps.lifecycleService;
  const workspaceId = deps.workspaceId;

  if (agenticConfig.requiresWorkspace && !workspaceId) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Agentic skill "${pkg.skillName}" requires a workspace (agenticConfig.requiresWorkspace=true) but none is bound.`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  // If no workspace but one is not required, we still need one for run tracking
  if (!workspaceId) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Agentic skill "${pkg.skillName}" needs a workspace for run tracking even when requiresWorkspace is false. Bind a workspace before launching agentic skills.`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  // Start a workspace run — or adopt an existing queued run (e.g. created by retryRun)
  let run;
  try {
    const existing = await lifecycle.getActiveRun(workspaceId);
    if (existing && existing.status === 'queued') {
      run = existing;
      console.info(`[agentic-engine] Adopting existing queued run ${run.id} for workspace ${workspaceId}`);
    } else {
      run = await lifecycle.startRun(workspaceId, definition.skillId, 'agentic:init');
    }
  } catch (err) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Failed to start agentic run: ${err instanceof Error ? err.message : String(err)}`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  const runId = run.id;

  // Enrich run with agentic metadata
  run.executionMode = 'agentic';
  run.stepCount = 0;
  run.stepBudget = agenticConfig.defaultStepBudget;
  run.supportsBackgroundExecution = agenticConfig.supportsBackgroundExecution;

  // Transition to running
  try {
    await lifecycle.transitionTo(runId, 'running', 'agentic execution started');
  } catch (err) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Failed to transition agentic run to running: ${err instanceof Error ? err.message : String(err)}`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  // Build the host.run API with step budget enforcement
  const stepState = { count: 0 };
  const hostRun = createAgenticHostRun(
    lifecycle,
    runId,
    agenticConfig,
    stepState,
  );

  // Inject host.run into the execution
  const enrichedDeps: ExecutionModeRouterDeps = {
    ...deps,
    _hostRunOverride: hostRun,
  };

  try {
    console.info(`[agentic-engine] Calling executeSkillModule for "${pkg.skillName}"...`);
    const result = await executeSkillModule(enrichedDeps, definition, pkg);
    console.info(`[agentic-engine] executeSkillModule returned for "${pkg.skillName}":`, {
      status: result.status,
      error: result.error,
      duration: result.totalDuration,
      steps: stepState.count,
    });

    // Update final step count on the run
    await lifecycle.updateProgress(runId, {
      step: `completed (${stepState.count} steps)`,
    }).catch(() => {});

    if (result.status === 'completed') {
      await lifecycle.markCompleted(runId);
    } else if (result.status === 'failed' || result.status === 'timeout') {
      // Cancel any pending user input requests left over from before the failure
      await lifecycle.cancelPendingInputsForRun(runId).catch(() => {});
      // Create a checkpoint on failure if steps were executed
      if (stepState.count > 0) {
        await lifecycle.createCheckpoint(runId).catch(() => {});
        await lifecycle.markRecoverable(runId, { dirty: true }).catch(() => {});
      }
      await lifecycle.markFailed(runId, result.error ?? undefined);
    }

    return result;
  } catch (err) {
    if (err instanceof SkillBudgetExceededSignal) {
      return {
        executionId: definition.executionId,
        skillId: definition.skillId,
        status: 'budget_exceeded',
        result: null,
        error: err.message,
        totalDuration: performance.now() - start,
        llmCallCount: 0,
        toolCallCount: 0,
      };
    }

    if (err instanceof SkillPausedSignal) {
      return {
        executionId: definition.executionId,
        skillId: definition.skillId,
        status: 'paused',
        result: null,
        error: null,
        totalDuration: performance.now() - start,
        llmCallCount: 0,
        toolCallCount: 0,
      };
    }

    if (err instanceof SkillWaitingInputSignal) {
      return {
        executionId: definition.executionId,
        skillId: definition.skillId,
        status: 'waiting_input',
        result: null,
        error: null,
        totalDuration: performance.now() - start,
        llmCallCount: 0,
        toolCallCount: 0,
      };
    }

    if (err instanceof SkillWaitingBridgeJobSignal) {
      return {
        executionId: definition.executionId,
        skillId: definition.skillId,
        status: 'waiting_bridge_job',
        result: null,
        error: null,
        totalDuration: performance.now() - start,
        llmCallCount: 0,
        toolCallCount: 0,
      };
    }

    const errorMsg = err instanceof Error ? err.message : String(err);

    // Cancel any pending user input requests left over from before the failure
    await lifecycle.cancelPendingInputsForRun(runId).catch(() => {});
    // Checkpoint if steps were taken, then mark failed
    if (stepState.count > 0) {
      await lifecycle.createCheckpoint(runId).catch(() => {});
      await lifecycle.markRecoverable(runId, { dirty: true }).catch(() => {});
    }
    await lifecycle.markFailed(runId, errorMsg).catch(() => {});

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
}

function createAgenticHostRun(
  lifecycle: WorkspaceRunLifecycleService,
  runId: UUIDv7,
  config: SkillAgenticConfig,
  stepState: { count: number },
): SkillHostRun {
  const maxSteps = config.maxStepsPerRun ?? RUNTIME_MAX_STEPS_CEILING;
  const softBudget = config.defaultStepBudget;

  return {
    async pause(reason: string): Promise<void> {
      // Checkpoint before pausing
      await lifecycle.createCheckpoint(runId);
      await lifecycle.transitionTo(runId, 'paused', reason);
      throw new SkillPausedSignal(reason);
    },

    async requestInput(opts: {
      title: string;
      message: string;
      inputSchema: Record<string, unknown>;
    }): Promise<Record<string, unknown>> {
      await lifecycle.createCheckpoint(runId);
      const request = await lifecycle.requestUserInput(runId, opts);
      throw new SkillWaitingInputSignal(request.id);
    },

    async checkpoint(): Promise<void> {
      await lifecycle.createCheckpoint(runId);
    },

    reportStep(label: string, role?: string): void {
      stepState.count++;

      // Update progress with step and optional role
      const progressOpts: { step: string; role?: string } = { step: label };
      if (role !== undefined) {
        progressOpts.role = role;
      }
      lifecycle.updateProgress(runId, progressOpts).catch(() => {});

      // Hard limit: halt when step count reaches maxStepsPerRun (or runtime ceiling)
      if (stepState.count >= maxSteps) {
        // Create checkpoint synchronously in the throw path won't work,
        // so we initiate it and throw immediately. The engine's catch block
        // will also attempt a checkpoint.
        lifecycle.createCheckpoint(runId).catch(() => {});
        lifecycle.transitionTo(runId, 'paused', 'step budget exceeded').catch(() => {});
        throw new SkillBudgetExceededSignal(stepState.count, maxSteps);
      }

      // Soft limit: auto-checkpoint at defaultStepBudget boundary
      if (softBudget !== null && stepState.count === softBudget) {
        lifecycle.createCheckpoint(runId).catch(() => {});
      }
    },

    getStepCount(): number {
      return stepState.count;
    },

    getStepBudget(): number | null {
      return softBudget;
    },
  };
}
