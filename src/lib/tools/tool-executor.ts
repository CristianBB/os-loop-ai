import type {
  ToolExecutionRequest,
  ToolExecutionResult,
  UUIDv7,
  IsoDateString,
  RuntimeEventType,
  RuntimeEventOf,
} from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { ToolRegistry } from './tool-registry';
import { validateAgainstSchema } from './validate-schema';
import type { UnifiedPolicyEngine } from '@/lib/policy/types';

export interface ToolExecutorDeps {
  registry: ToolRegistry;
  eventBus: RuntimeEventBus;
  policyEngine?: UnifiedPolicyEngine;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

function makeEvent<T extends RuntimeEventType>(
  deps: ToolExecutorDeps,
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

export async function executeTool(
  deps: ToolExecutorDeps,
  request: ToolExecutionRequest,
): Promise<ToolExecutionResult> {
  const start = performance.now();

  // 1. Resolve tool
  const registration = deps.registry.resolve(request.toolId);
  if (!registration) {
    const duration = performance.now() - start;
    const errorMsg = `Tool "${request.toolId}" not found in registry`;

    deps.eventBus.emit(
      makeEvent(deps, request.runId, 'tool.failed', {
        toolId: request.toolId,
        error: errorMsg,
        duration,
      }),
    );

    return {
      executionId: request.executionId,
      toolId: request.toolId,
      status: 'failed',
      result: null,
      error: errorMsg,
      duration,
    };
  }

  const { handler, manifest } = registration;

  // 2. Validate input
  const inputValidation = validateAgainstSchema(request.args, manifest.inputSchema);
  if (!inputValidation.valid) {
    const duration = performance.now() - start;
    const errorMsg = `Input validation failed: ${inputValidation.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`;

    deps.eventBus.emit(
      makeEvent(deps, request.runId, 'tool.failed', {
        toolId: request.toolId,
        error: errorMsg,
        duration,
      }),
    );

    return {
      executionId: request.executionId,
      toolId: request.toolId,
      status: 'failed',
      result: null,
      error: errorMsg,
      duration,
    };
  }

  // 3. Policy check via unified policy engine
  if (deps.policyEngine) {
    const policyDecision = deps.policyEngine.evaluate('tool.execute', {
      toolName: manifest.name,
      toolArgs: request.args,
      userInitiated: false,
    });

    if (policyDecision.outcome === 'deny') {
      const duration = performance.now() - start;
      const errorMsg = `Policy denied: ${policyDecision.message}`;

      deps.eventBus.emit(
        makeEvent(deps, request.runId, 'tool.failed', {
          toolId: request.toolId,
          error: errorMsg,
          duration,
        }),
      );

      return {
        executionId: request.executionId,
        toolId: request.toolId,
        status: 'failed',
        result: null,
        error: errorMsg,
        duration,
      };
    }

    if (policyDecision.outcome === 'require_user_approval') {
      const duration = performance.now() - start;
      const errorMsg = `Approval required: ${policyDecision.message}`;

      return {
        executionId: request.executionId,
        toolId: request.toolId,
        status: 'failed',
        result: null,
        error: errorMsg,
        duration,
      };
    }
  }

  // 4. Emit tool.started
  deps.eventBus.emit(
    makeEvent(deps, request.runId, 'tool.started', {
      toolId: request.toolId,
      toolName: manifest.name,
      args: request.args,
    }),
  );

  // 5. Execute
  try {
    const result = await handler.execute(request.args, {
      runId: request.runId,
      executionId: request.executionId,
    });

    // 6. Validate output
    const outputValidation = validateAgainstSchema(result, manifest.outputSchema);
    if (!outputValidation.valid) {
      const duration = performance.now() - start;
      const errorMsg = `Output validation failed: ${outputValidation.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`;

      deps.eventBus.emit(
        makeEvent(deps, request.runId, 'tool.failed', {
          toolId: request.toolId,
          error: errorMsg,
          duration,
        }),
      );

      return {
        executionId: request.executionId,
        toolId: request.toolId,
        status: 'failed',
        result: null,
        error: errorMsg,
        duration,
      };
    }

    // 7. Success
    const duration = performance.now() - start;

    deps.eventBus.emit(
      makeEvent(deps, request.runId, 'tool.completed', {
        toolId: request.toolId,
        result,
        duration,
      }),
    );

    return {
      executionId: request.executionId,
      toolId: request.toolId,
      status: 'completed',
      result,
      error: null,
      duration,
    };
  } catch (err) {
    const duration = performance.now() - start;
    const errorMsg = err instanceof Error ? err.message : String(err);

    deps.eventBus.emit(
      makeEvent(deps, request.runId, 'tool.failed', {
        toolId: request.toolId,
        error: errorMsg,
        duration,
      }),
    );

    return {
      executionId: request.executionId,
      toolId: request.toolId,
      status: 'failed',
      result: null,
      error: errorMsg,
      duration,
    };
  }
}
