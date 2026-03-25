import type {
  SkillExecutionDefinition,
  SkillExecutionResult,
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
  llmCallCount: number;
  toolCallCount: number;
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
  moduleSource: string,
): Promise<SkillExecutionResult> {
  const start = performance.now();

  deps.eventBus.emit(
    makeEvent(deps, definition.runId, 'skill.started', {
      skillId: definition.skillId,
      skillName: '',
    }),
  );

  const state: ExecutionState = {
    llmCallCount: 0,
    toolCallCount: 0,
    returnValue: undefined,
  };

  const executionPromise = executeModule(deps, definition, moduleSource, state);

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
        totalDuration: duration,
        llmCallCount: state.llmCallCount,
        toolCallCount: state.toolCallCount,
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
        totalDuration: duration,
        llmCallCount: state.llmCallCount,
        toolCallCount: state.toolCallCount,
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
      totalDuration: duration,
      llmCallCount: state.llmCallCount,
      toolCallCount: state.toolCallCount,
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
      totalDuration: duration,
      llmCallCount: state.llmCallCount,
      toolCallCount: state.toolCallCount,
    };
  }
}

async function executeModule(
  deps: SkillExecutionDeps,
  definition: SkillExecutionDefinition,
  moduleSource: string,
  state: ExecutionState,
): Promise<{ error?: string }> {
  if (!moduleSource || moduleSource.trim().length === 0) {
    return { error: 'Module source is empty' };
  }

  const context = buildExecutionContext(deps, definition, state);

  try {
    // Construct a Function from the module source that receives the skill context
    // as a parameter. The module is expected to export an `execute` function.
    const wrappedSource = `
      "use strict";
      const module = { exports: {} };
      const exports = module.exports;
      ${moduleSource}
      const __executeFn = module.exports.execute || module.exports.default;
      if (typeof __executeFn !== 'function') {
        throw new Error('Module must export an "execute" function or a default export');
      }
      return __executeFn(__ctx);
    `;

    const executor = new Function('__ctx', wrappedSource);
    const result = await executor(context);
    state.returnValue = result;

    deps.eventBus.emit(
      makeEvent(deps, definition.runId, 'skill.progress', {
        skillId: definition.skillId,
        progress: 1,
        message: 'Module execution completed',
      }),
    );

    return {};
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { error: errorMsg };
  }
}

function buildExecutionContext(
  deps: SkillExecutionDeps,
  definition: SkillExecutionDefinition,
  state: ExecutionState,
): Record<string, unknown> {
  return {
    args: { ...definition.args },
    skillId: definition.skillId,
    executionId: definition.executionId,
    runId: definition.runId,

    async callTool(toolId: string, args: Record<string, unknown>): Promise<unknown> {
      const registration = deps.toolRegistry.resolve(toolId);
      if (!registration) {
        throw new Error(`Tool "${toolId}" not found in registry`);
      }
      state.toolCallCount++;
      return registration.handler.execute(args, {
        runId: definition.runId,
        executionId: definition.executionId,
        policySet: deps.policySet,
      });
    },

    async invokeSkill(skillId: string, args: Record<string, unknown>): Promise<unknown> {
      const registration = deps.skillRegistry.resolve(skillId);
      if (!registration) {
        throw new Error(`Skill "${skillId}" not found in registry`);
      }

      const nestedState: ExecutionState = {
        llmCallCount: 0,
        toolCallCount: 0,
        returnValue: undefined,
      };

      const nestedResult = await executeModule(
        deps,
        {
          ...definition,
          skillId: skillId as UUIDv7,
          executionId: deps.idGen(),
        },
        registration.package.moduleSource,
        nestedState,
      );

      state.llmCallCount += nestedState.llmCallCount;
      state.toolCallCount += nestedState.toolCallCount;

      if (nestedResult.error) {
        throw new Error(nestedResult.error);
      }

      return nestedState.returnValue;
    },

    requestLlmCall(): { __type: string } {
      state.llmCallCount++;
      return { __type: 'llm_call_tracked' };
    },

    log(message: string): void {
      deps.eventBus.emit(
        makeEvent(deps, definition.runId, 'skill.progress', {
          skillId: definition.skillId,
          progress: 0,
          message,
        }),
      );
    },
  };
}

// --- Safe expression evaluator (kept for backward compatibility with tests/utilities) ---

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

  // Simple path resolution -> truthiness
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
