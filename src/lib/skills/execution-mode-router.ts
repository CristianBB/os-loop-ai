import type { SkillModuleExecutionResult, SkillExecutionDefinition, UUIDv7 } from '@/types';
import type { WorkspaceRunLifecycleService } from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { SkillModuleExecutorDeps, SkillModulePackage } from './skill-module-executor';
import { executeSkillModule } from './skill-module-executor';
import { executeFlowSkill } from './flow-execution-engine';
import { executeAgenticSkill } from './agentic-execution-engine';

export interface ExecutionModeRouterDeps extends SkillModuleExecutorDeps {
  lifecycleService?: WorkspaceRunLifecycleService;
}

/**
 * Routes skill execution based on manifest.executionMode.
 *
 * - 'declarative' (default): direct single-call execution via executeSkillModule
 * - 'flow': step-driven deterministic execution with lifecycle integration
 * - 'agentic': supervised sub-run with step budgets, checkpoints, pause/resume
 */
export async function routeSkillExecution(
  deps: ExecutionModeRouterDeps,
  definition: SkillExecutionDefinition,
  pkg: SkillModulePackage,
): Promise<SkillModuleExecutionResult> {
  const mode = pkg.manifest.executionMode ?? definition.executionMode ?? 'declarative';

  switch (mode) {
    case 'declarative':
      return executeSkillModule(deps, definition, pkg);

    case 'flow':
      return executeFlowSkill(deps, definition, pkg);

    case 'agentic': {
      const agenticConfig = pkg.manifest.agenticConfig ?? definition.agenticConfig;
      if (!agenticConfig) {
        return makeFailedResult(
          definition,
          `Agentic skill "${pkg.skillName}" requires agenticConfig in manifest but none was found.`,
        );
      }
      return executeAgenticSkill(deps, definition, pkg);
    }

    default:
      return makeFailedResult(
        definition,
        `Unknown executionMode "${mode}" for skill "${pkg.skillName}". Expected: declarative, flow, or agentic.`,
      );
  }
}

function makeFailedResult(
  definition: SkillExecutionDefinition,
  error: string,
): SkillModuleExecutionResult {
  return {
    executionId: definition.executionId,
    skillId: definition.skillId,
    status: 'failed',
    result: null,
    error,
    totalDuration: 0,
    llmCallCount: 0,
    toolCallCount: 0,
  };
}
