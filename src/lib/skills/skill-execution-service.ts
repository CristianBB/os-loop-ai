import type {
  SkillStep,
  SkillExecutionDefinition,
  SkillExecutionResult,
  SkillStepResult,
  UUIDv7,
  IsoDateString,
  PolicySet,
  RuntimeEventType,
  RuntimeEventOf,
} from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import type { SkillRegistry } from './skill-registry';

export interface SkillExecutionDeps {
  toolRegistry: ToolRegistry;
  skillRegistry: SkillRegistry;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  policySet: PolicySet | null;
  maxLoopIterations: number;
  maxRecursionDepth: number;
}

interface ExecutionState {
  variables: Record<string, unknown>;
  stepResults: SkillStepResult[];
  returned: boolean;
  returnValue: unknown;
}

function makeEvent<T extends RuntimeEventType>(
  deps: SkillExecutionDeps,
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

export async function executeSkill(
  deps: SkillExecutionDeps,
  definition: SkillExecutionDefinition,
  steps: SkillStep[],
): Promise<SkillExecutionResult> {
  const start = performance.now();

  deps.eventBus.emit(
    makeEvent(deps, definition.runId, 'skill.started', {
      skillId: definition.skillId,
      skillName: '',
    }),
  );

  const state: ExecutionState = {
    variables: { ...definition.args },
    stepResults: [],
    returned: false,
    returnValue: undefined,
  };

  const executionPromise = executeStepsInternal(deps, definition, steps, state, 0);

  const timeoutPromise = new Promise<'timeout'>((resolve) => {
    setTimeout(() => resolve('timeout'), definition.timeout);
  });

  try {
    const raceResult = await Promise.race([executionPromise, timeoutPromise]);

    if (raceResult === 'timeout') {
      const duration = performance.now() - start;
      deps.eventBus.emit(
        makeEvent(deps, definition.runId, 'skill.failed', {
          skillId: definition.skillId,
          error: 'Execution timeout exceeded',
          duration,
        }),
      );
      return {
        executionId: definition.executionId,
        skillId: definition.skillId,
        status: 'timeout',
        result: null,
        error: 'Execution timeout exceeded',
        stepResults: state.stepResults,
        totalDuration: duration,
      };
    }

    const duration = performance.now() - start;

    if (raceResult && typeof raceResult === 'object' && 'error' in raceResult && raceResult.error) {
      deps.eventBus.emit(
        makeEvent(deps, definition.runId, 'skill.failed', {
          skillId: definition.skillId,
          error: raceResult.error as string,
          duration,
        }),
      );
      return {
        executionId: definition.executionId,
        skillId: definition.skillId,
        status: 'failed',
        result: null,
        error: raceResult.error as string,
        stepResults: state.stepResults,
        totalDuration: duration,
      };
    }

    deps.eventBus.emit(
      makeEvent(deps, definition.runId, 'skill.completed', {
        skillId: definition.skillId,
        result: state.returnValue,
        duration,
      }),
    );

    return {
      executionId: definition.executionId,
      skillId: definition.skillId,
      status: 'completed',
      result: state.returnValue,
      error: null,
      stepResults: state.stepResults,
      totalDuration: duration,
    };
  } catch (err) {
    const duration = performance.now() - start;
    const errorMsg = err instanceof Error ? err.message : String(err);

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
      stepResults: state.stepResults,
      totalDuration: duration,
    };
  }
}

async function executeStepsInternal(
  deps: SkillExecutionDeps,
  definition: SkillExecutionDefinition,
  steps: SkillStep[],
  state: ExecutionState,
  depth: number,
): Promise<{ error?: string }> {
  for (let i = 0; i < steps.length; i++) {
    if (state.returned) break;

    const step = steps[i];
    const stepStart = performance.now();

    try {
      const result = await executeStep(deps, definition, step, state, depth);
      const stepDuration = performance.now() - stepStart;

      state.stepResults.push({
        stepIndex: i,
        stepType: step.type,
        result,
        error: null,
        duration: stepDuration,
      });

      deps.eventBus.emit(
        makeEvent(deps, definition.runId, 'skill.progress', {
          skillId: definition.skillId,
          progress: (i + 1) / steps.length,
          message: `Completed step ${i + 1}/${steps.length} (${step.type})`,
        }),
      );
    } catch (err) {
      const stepDuration = performance.now() - stepStart;
      const errorMsg = err instanceof Error ? err.message : String(err);

      state.stepResults.push({
        stepIndex: i,
        stepType: step.type,
        result: null,
        error: errorMsg,
        duration: stepDuration,
      });

      return { error: errorMsg };
    }
  }

  return {};
}

async function executeStep(
  deps: SkillExecutionDeps,
  definition: SkillExecutionDefinition,
  step: SkillStep,
  state: ExecutionState,
  depth: number,
): Promise<unknown> {
  switch (step.type) {
    case 'return': {
      state.returned = true;
      state.returnValue = step.value;
      return step.value;
    }

    case 'tool_call': {
      const registration = deps.toolRegistry.resolve(step.toolId);
      if (!registration) {
        throw new Error(`Tool "${step.toolId}" not found in registry`);
      }

      const result = await registration.handler.execute(step.args, {
        runId: definition.runId,
        executionId: definition.executionId,
        policySet: deps.policySet,
      });

      state.variables['$lastResult'] = result;
      return result;
    }

    case 'llm_call': {
      const marker = {
        __type: 'llm_call_pending',
        prompt: step.prompt,
        model: step.model,
        temperature: step.temperature,
      };
      state.variables['$lastResult'] = marker;
      return marker;
    }

    case 'condition': {
      const conditionResult = evaluateExpression(step.expression, state.variables);
      const branch = conditionResult ? step.ifTrue : step.ifFalse;
      const branchResult = await executeStepsInternal(deps, definition, branch, state, depth);
      if (branchResult.error) throw new Error(branchResult.error);
      return conditionResult;
    }

    case 'loop': {
      const collection = resolveVariablePath(step.collection, state.variables);
      if (!Array.isArray(collection)) {
        throw new Error(`Loop collection "${step.collection}" is not an array`);
      }

      const maxIter = step.maxIterations ?? deps.maxLoopIterations;
      const limit = Math.min(collection.length, maxIter);

      for (let i = 0; i < limit; i++) {
        if (state.returned) break;
        state.variables[step.itemVar] = collection[i];
        const loopResult = await executeStepsInternal(deps, definition, step.body, state, depth);
        if (loopResult.error) throw new Error(loopResult.error);
      }
      return null;
    }

    case 'invoke_skill': {
      if (depth >= deps.maxRecursionDepth) {
        throw new Error(`Maximum recursion depth (${deps.maxRecursionDepth}) exceeded`);
      }

      const registration = deps.skillRegistry.resolve(step.skillId);
      if (!registration) {
        throw new Error(`Skill "${step.skillId}" not found in registry`);
      }

      const nestedState: ExecutionState = {
        variables: { ...step.args },
        stepResults: [],
        returned: false,
        returnValue: undefined,
      };

      const nestedResult = await executeStepsInternal(
        deps,
        definition,
        registration.package.steps,
        nestedState,
        depth + 1,
      );

      if (nestedResult.error) throw new Error(nestedResult.error);
      state.variables['$lastResult'] = nestedState.returnValue;
      return nestedState.returnValue;
    }
  }
}

// --- Safe expression evaluator ---

const DANGEROUS_KEYS = new Set(['constructor', '__proto__', 'prototype']);

export function evaluateExpression(
  expression: string,
  variables: Record<string, unknown>,
): boolean {
  const trimmed = expression.trim();

  // Negation: !expr
  if (trimmed.startsWith('!')) {
    return !evaluateExpression(trimmed.slice(1), variables);
  }

  // Equality: path == 'value' or path == "value"
  const eqMatch = trimmed.match(/^(.+?)\s*==\s*'([^']*)'$/) ?? trimmed.match(/^(.+?)\s*==\s*"([^"]*)"$/);
  if (eqMatch) {
    const resolved = resolveVariablePath(eqMatch[1].trim(), variables);
    return resolved === eqMatch[2];
  }

  // Simple path resolution → truthiness
  const value = resolveVariablePath(trimmed, variables);
  return !!value;
}

function resolveVariablePath(path: string, variables: Record<string, unknown>): unknown {
  const parts = path.trim().split('.');

  let current: unknown = variables;
  for (const part of parts) {
    if (DANGEROUS_KEYS.has(part)) return undefined;
    if (current === null || current === undefined) return undefined;
    if (typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }

  return current;
}
