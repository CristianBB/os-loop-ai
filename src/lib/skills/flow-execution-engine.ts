import type { SkillModuleExecutionResult, SkillExecutionDefinition, SkillHostRun, UUIDv7 } from '@/types';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { SkillModulePackage } from './skill-module-executor';
import type { ExecutionModeRouterDeps } from './execution-mode-router';
import { executeSkillModule } from './skill-module-executor';
import { SkillPausedSignal, SkillWaitingInputSignal, isSkillSignal } from './execution-signals';

/**
 * Executes a flow skill: step-driven, deterministic execution with lifecycle integration.
 *
 * Flow skills:
 * - Have no open-ended reasoning loop
 * - Can update workspace state, create artifacts, pause for approval/input, wait for bridge jobs
 * - Receive host.run with pause(), requestInput(), checkpoint(), reportStep()
 */
export async function executeFlowSkill(
  deps: ExecutionModeRouterDeps,
  definition: SkillExecutionDefinition,
  pkg: SkillModulePackage,
): Promise<SkillModuleExecutionResult> {
  const start = performance.now();

  if (!deps.lifecycleService) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Flow skill "${pkg.skillName}" requires a lifecycle service but none was provided.`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  const lifecycle = deps.lifecycleService;
  const workspaceId = deps.workspaceId;

  // Flow execution always requires a workspace because its value proposition is
  // lifecycle tracking via WorkspaceRun. The manifest's workspaceSupport: "optional"
  // describes the skill's preference, but the flow engine inherently needs run tracking.
  if (!workspaceId) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Flow skill "${pkg.skillName}" requires an active workspace but none is bound.`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  // Start a workspace run for this flow execution
  let run;
  try {
    run = await lifecycle.startRun(workspaceId, definition.skillId, 'flow:init');
  } catch (err) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Failed to start flow run: ${err instanceof Error ? err.message : String(err)}`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  const runId = run.id;

  // Transition to running
  try {
    await lifecycle.transitionTo(runId, 'running', 'flow execution started');
  } catch (err) {
    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'failed',
      result: null,
      error: `Failed to transition flow run to running: ${err instanceof Error ? err.message : String(err)}`,
      totalDuration: performance.now() - start,
      llmCallCount: 0,
      toolCallCount: 0,
    };
  }

  // Build the host.run API wired to the lifecycle service
  const stepState = { count: 0 };
  const hostRun = createFlowHostRun(lifecycle, runId, stepState);

  // Inject host.run into the package's host capabilities by passing through executeSkillModule
  // with an enriched deps that includes a hostRunOverride
  const enrichedDeps: ExecutionModeRouterDeps = {
    ...deps,
    // We signal to the host capability factory that a run API should be attached
    _hostRunOverride: hostRun,
  };

  try {
    const result = await executeSkillModule(enrichedDeps, definition, pkg);

    if (result.status === 'completed') {
      await lifecycle.markCompleted(runId);
    } else if (result.status === 'failed' || result.status === 'timeout') {
      await lifecycle.markFailed(runId, result.error ?? undefined);
    }

    return result;
  } catch (err) {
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

    const errorMsg = err instanceof Error ? err.message : String(err);
    // Checkpoint before marking failed if steps were executed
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

function createFlowHostRun(
  lifecycle: WorkspaceRunLifecycleService,
  runId: UUIDv7,
  stepState: { count: number },
): SkillHostRun {
  return {
    async pause(reason: string): Promise<void> {
      await lifecycle.transitionTo(runId, 'paused', reason);
      throw new SkillPausedSignal(reason);
    },

    async requestInput(opts: {
      title: string;
      message: string;
      inputSchema: Record<string, unknown>;
    }): Promise<Record<string, unknown>> {
      const request = await lifecycle.requestUserInput(runId, opts);
      throw new SkillWaitingInputSignal(request.id);
    },

    async checkpoint(): Promise<void> {
      await lifecycle.createCheckpoint(runId);
    },

    reportStep(label: string, _role?: string): void {
      stepState.count++;
      lifecycle.updateProgress(runId, { step: label }).catch(() => {});
    },

    getStepCount(): number {
      return stepState.count;
    },

    getStepBudget(): number | null {
      return null; // Flow skills don't have step budgets
    },
  };
}
