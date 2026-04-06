import type {
  UUIDv7,
  IsoDateString,
  AgentRun,
  AgentRunStep,
  RunCheckpoint,
  CheckpointPhase,
  RunTrigger,
  ConversationMessage,
  ConversationCheckpointSummary,
  MemoryCategory,
  LlmProvider,
  EmbeddingProvider,
  NormalizedMessage,
  ToolCallRequest,
  ToolCallResult,
} from '@/types';
import type {
  AgentRunRepository,
  AgentRunStepRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
  MemoryEntryRepository,
  ApprovalRequestRepository,
  ApprovalDecisionRepository,
  RunCheckpointRepository,
} from '@/lib/db/repositories/interfaces';
import type { AgentStateBundle } from '@/lib/agent/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { CompactionConfig, Summarizer } from '@/lib/conversations/compaction-service';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
import {
  createStreamingMessage,
  startStreaming,
  appendChunk,
  finalizeMessage,
} from '@/lib/conversations/message-service';
import { buildPlannerContext } from './planner-context-builder';
import { buildToolDefinitions } from './tool-definition-builder';
import { plannerContextToMessages } from '@/lib/providers/context-mapper';
import type { RuntimeCapabilitySnapshot } from './runtime-capability-snapshot';
import type { UnifiedPolicyEngine, PolicyAction, PolicyDecision } from '@/lib/policy/types';
import { createApprovalRequest } from './approval-workflow-service';
import { createThinkingSummaryEmitter } from './thinking-summary-emitter';
import { validateCheckpointConsistency } from '@/lib/conversations/recovery-service';

/**
 * Validates that an AgentRun's lineage fields are mutually exclusive.
 * A run cannot be both a resume (predecessorRunId) and a retry (retriedFromRunId).
 */
export function validateRunLineage(run: AgentRun): void {
  if (run.predecessorRunId !== null && run.retriedFromRunId !== null) {
    throw new Error(
      `Invalid run lineage: run ${run.id} has both predecessorRunId (${run.predecessorRunId}) and retriedFromRunId (${run.retriedFromRunId}). These are mutually exclusive.`,
    );
  }
}

/**
 * Maps specific tool names to their domain-specific policy actions.
 * When a tool has a domain policy action, the engine evaluates it BEFORE
 * the generic 'tool.execute' policy, allowing domain rules (e.g. mcpAgentRequestedServerRule)
 * to gate execution with approval.
 */
const TOOL_POLICY_ACTION_MAP: Record<string, PolicyAction> = {
  mcp_request_add_server: 'mcp.request_add_server',
  system_get_os_info: 'system.get_os_info',
  system_list_tools: 'system.list_tools',
  system_locate_tools: 'system.locate_tools',
  system_install_tool: 'system.install_tool',
  system_execute_command: 'system.execute_command',
  system_terminate_command_run: 'system.terminate_command_run',
  system_list_install_recipes: 'system.list_install_recipes',
  system_resolve_install_recipe: 'system.resolve_install_recipe',
};

/**
 * Returns the domain-specific policy decision for a tool call, or null if
 * no domain policy applies (fall through to generic 'tool.execute').
 */
function evaluateDomainToolPolicy(
  policyEngine: UnifiedPolicyEngine,
  toolName: string,
  toolArgs: Record<string, unknown>,
  runId: UUIDv7,
  bridgeActive?: boolean,
): PolicyDecision | null {
  const domainAction = TOOL_POLICY_ACTION_MAP[toolName];
  if (!domainAction) return null;

  const decision = policyEngine.evaluate(domainAction, {
    toolName,
    toolArgs,
    agentRunId: runId,
    userInitiated: false,
    bridgeActive,
  });

  // Only intercept deny/require_user_approval; 'allow' falls through to generic check
  if (decision.outcome === 'allow') return null;
  return decision;
}

/**
 * Builds gatedAction data for an approval request, enriching with domain-specific
 * metadata when applicable (e.g. mcpServerProposal for MCP server addition).
 */
export function buildGatedAction(
  toolCallId: string,
  toolName: string,
  args: Record<string, unknown>,
): Record<string, unknown> {
  const base: Record<string, unknown> = { toolCallId, toolName, args };

  if (toolName === 'mcp_request_add_server') {
    base.mcpServerProposal = {
      name: args.name,
      url: args.url,
      transportType: args.transportType,
      reason: args.reason,
    };
  }

  if (toolName === 'system_install_tool') {
    base.systemInstallProposal = {
      toolId: args.toolId,
      displayName: args.displayName,
      installMethod: args.installMethod,
      requestedVersion: args.requestedVersion ?? null,
      reason: args.reason,
      installSource: args.installSource ?? null,
    };
  }

  if (toolName === 'system_execute_command') {
    base.systemCommandProposal = {
      command: args.command,
      args: args.args,
      workingDirectory: args.workingDirectory ?? null,
      reason: args.reason,
    };
  }

  return base;
}

export interface AgentRuntimeEngineDeps {
  runRepo: AgentRunRepository;
  runStepRepo: AgentRunStepRepository;
  messageRepo: ConversationMessageRepository;
  checkpointRepo: CheckpointSummaryRepository;
  memoryRepo: MemoryEntryRepository;
  llmProvider: LlmProvider;
  embeddingProvider: EmbeddingProvider;
  eventBus: RuntimeEventBus;
  toolRegistry: ToolRegistry;
  agentState: AgentStateBundle;
  agentId: UUIDv7;
  approvalRequestRepo?: ApprovalRequestRepository;
  approvalDecisionRepo?: ApprovalDecisionRepository;
  compactionConfig: CompactionConfig;
  summarizer: Summarizer;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
  maxLoopIterations?: number;
  policyEngine?: UnifiedPolicyEngine;
  runtimeCapabilities?: RuntimeCapabilitySnapshot;
  checkpointWriter?: RunCheckpointRepository;
  abortSignal?: AbortSignal;
  activeWorkspaceId?: UUIDv7;
}

export interface RunResult {
  run: AgentRun;
  steps: AgentRunStep[];
  paused: boolean;
  pauseReason?: string;
}

export async function executeRun(
  deps: AgentRuntimeEngineDeps,
  sessionId: UUIDv7,
  trigger: RunTrigger,
  activeObjective: string,
  recentMessages: ConversationMessage[],
  checkpointSummaries: ConversationCheckpointSummary[],
  retrievedMemories: Array<{ content: string; category: MemoryCategory; score: number }>,
  retriedFromRunId?: UUIDv7,
): Promise<RunResult> {
  const {
    runRepo,
    runStepRepo,
    messageRepo,
    llmProvider,
    eventBus,
    toolRegistry,
    agentState,
    idGen,
    tsGen,
  } = deps;

  const maxIterations = deps.maxLoopIterations ?? 100;
  const runId = idGen();
  const startedAt = tsGen();
  const runPerfStart = performance.now();

  // Determine effective trigger: if this is a retry, override trigger
  const effectiveTrigger = retriedFromRunId ? 'retry' as const : trigger;

  // Create and persist the run
  const run: AgentRun = {
    id: runId,
    sessionId,
    trigger: effectiveTrigger,
    status: 'running',
    startedAt,
    completedAt: null,
    toolCallsExecuted: 0,
    error: null,
    predecessorRunId: null,
    retriedFromRunId: retriedFromRunId ?? null,
  };
  validateRunLineage(run);
  await runRepo.put(run);

  // Emit run.created
  eventBus.emit({
    eventId: idGen(),
    runId,
    timestamp: tsGen(),
    type: 'run.created',
    payload: {
      sessionId,
      trigger: effectiveTrigger,
      ...(retriedFromRunId ? { retriedFromRunId } : {}),
    },
  });

  const steps: AgentRunStep[] = [];
  let stepNumber = 0;
  let paused = false;
  let pauseReason: string | undefined;
  const allCompletedToolCallIds = new Set<string>();

  // Build sensitive patterns for thinking sanitization
  const sensitivePatterns: string[] = [];
  if (agentState.policySet) {
    sensitivePatterns.push(JSON.stringify(agentState.policySet.memoryAcceptanceThresholds));
  }

  const thinkingEmitter = createThinkingSummaryEmitter({
    eventBus,
    runId,
    idGen,
    tsGen,
    sensitivePatterns,
  });

  // Build system prompt and initial messages
  const plannerContext = buildPlannerContext({
    agentState,
    recentRawMessages: recentMessages,
    checkpointSummaries,
    retrievedMemories,
    activeObjective,
    runtimeCapabilities: deps.runtimeCapabilities,
  });

  const contextMessages = plannerContextToMessages(plannerContext);
  const systemPrompt = contextMessages.find((m) => m.role === 'system')?.content ?? '';
  const runMessages: NormalizedMessage[] = contextMessages.filter((m) => m.role !== 'system');

  // Build tool definitions from registry
  const tools = buildToolDefinitions(toolRegistry);
  console.info('[executeRun] Tool definitions for LLM (%d), workspace_manage=%s', tools.length, tools.some(t => t.name === 'workspace_manage'));

  let exitReason: 'completed' | 'paused' | 'max_iterations' | 'cancelled' = 'max_iterations';

  async function writeCheckpoint(
    phase: CheckpointPhase,
    iteration: number,
    pendingToolCalls: ToolCallRequest[],
    completedToolResults: ToolCallResult[],
    lastAssistantMsgId: UUIDv7 | null,
  ): Promise<void> {
    if (!deps.checkpointWriter) return;
    const checkpoint: RunCheckpoint = {
      id: idGen(),
      runId,
      sessionId,
      phase,
      iteration,
      lastUserMessageId: null,
      lastAssistantMessageId: lastAssistantMsgId,
      pendingToolCalls,
      completedToolResults,
      completedToolCallIds: [...allCompletedToolCallIds],
      accumulatedRunMessages: [...runMessages],
      systemPrompt,
      activeObjective,
      createdAt: tsGen(),
    };
    await deps.checkpointWriter.put(checkpoint);
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'run.checkpoint',
      payload: { runId, checkpointId: checkpoint.id, phase, iteration },
    });
  }

  try {
    for (let iteration = 0; iteration < maxIterations; iteration++) {
      // Check abort signal at start of each iteration
      if (deps.abortSignal?.aborted) {
        exitReason = 'cancelled';
        run.status = 'cancelled';
        run.error = 'Run cancelled';
        break;
      }

      // Checkpoint: pre-LLM call
      await writeCheckpoint('pre_llm_call', iteration, [], [], null);

      thinkingEmitter.emitThinkingStarted();

      // Accumulate stream output
      let streamedText = '';
      let streamedMsgId: UUIDv7 | null = null;
      let respondStreamStarted = false;

      const inProgressCalls = new Map<string, { name: string; argsJson: string }>();
      const completedCalls: ToolCallRequest[] = [];
      let stopReason: 'end_turn' | 'tool_use' = 'end_turn';

      for await (const chunk of llmProvider.generateResponseStream(systemPrompt, runMessages, tools)) {
        switch (chunk.type) {
          case 'text_delta': {
            if (!respondStreamStarted) {
              respondStreamStarted = true;
              const msg = await createStreamingMessage(messageRepo, sessionId, idGen, tsGen, runId);
              streamedMsgId = msg.id;
              await startStreaming(messageRepo, msg.id, tsGen);
              eventBus.emit({
                eventId: idGen(),
                runId,
                timestamp: tsGen(),
                type: 'assistant.message.started',
                payload: { messageId: msg.id },
              });
            }
            streamedText += chunk.content;
            await appendChunk(messageRepo, streamedMsgId!, chunk.content, tsGen);
            eventBus.emit({
              eventId: idGen(),
              runId,
              timestamp: tsGen(),
              type: 'assistant.message.delta',
              payload: { messageId: streamedMsgId!, content: chunk.content },
            });
            break;
          }
          case 'tool_call_start': {
            inProgressCalls.set(chunk.callId, { name: chunk.name, argsJson: '' });
            break;
          }
          case 'tool_call_delta': {
            const call = inProgressCalls.get(chunk.callId);
            if (call) call.argsJson += chunk.argsFragment;
            break;
          }
          case 'tool_call_end': {
            const call = inProgressCalls.get(chunk.callId);
            if (call) {
              let args: Record<string, unknown> = {};
              try {
                args = JSON.parse(call.argsJson || '{}');
              } catch {
                /* empty — treat as empty args */
              }
              completedCalls.push({ id: chunk.callId, name: call.name, args });
              inProgressCalls.delete(chunk.callId);
            }
            break;
          }
          case 'done': {
            stopReason = chunk.stopReason;
            break;
          }
        }
      }

      thinkingEmitter.emitThinkingCompleted();

      // Finalize streamed assistant message if any
      if (streamedMsgId) {
        await finalizeMessage(messageRepo, streamedMsgId, 'completed', tsGen);
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'assistant.message.completed',
          payload: { messageId: streamedMsgId, finalContent: streamedText },
        });
      }

      // If no tool calls, run is complete
      if (stopReason === 'end_turn' || completedCalls.length === 0) {
        exitReason = 'completed';
        break;
      }

      // Checkpoint: post-tool-calls-received
      await writeCheckpoint('post_tool_calls_received', iteration, completedCalls, [], streamedMsgId);

      // Execute tool calls
      const toolResults: ToolCallResult[] = [];

      for (const toolCall of completedCalls) {
        if (paused) break;

        // Replay guard: skip tool calls already completed in a prior iteration or predecessor run
        if (allCompletedToolCallIds.has(toolCall.id)) {
          const skipMsg = `Replay protection: tool call ${toolCall.id} already executed, skipping`;
          toolResults.push({ callId: toolCall.id, content: skipMsg, isError: false });
          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'tool.completed',
            payload: { toolId: 'replay-skipped', toolName: toolCall.name, result: skipMsg, duration: 0 },
          });
          continue;
        }

        const registration = toolRegistry.resolveByName(toolCall.name);

        if (!registration) {
          toolResults.push({
            callId: toolCall.id,
            content: `Tool "${toolCall.name}" not found`,
            isError: true,
          });

          stepNumber++;
          run.toolCallsExecuted = stepNumber;
          const step: AgentRunStep = {
            id: idGen(),
            runId,
            stepNumber,
            toolCallId: toolCall.id,
            toolName: toolCall.name,
            args: toolCall.args,
            result: `Tool "${toolCall.name}" not found`,
            isError: true,
            startedAt: tsGen(),
            completedAt: tsGen(),
          };
          steps.push(step);
          await runStepRepo.put(step);
          continue;
        }

        // Policy check via unified policy engine
        if (deps.policyEngine) {
          // Domain-specific policy (e.g. mcp.request_add_server) takes precedence
          const policyDecision = evaluateDomainToolPolicy(deps.policyEngine, toolCall.name, toolCall.args, runId, deps.runtimeCapabilities?.bridgeConnected)
            ?? deps.policyEngine.evaluate('tool.execute', {
              toolName: toolCall.name,
              toolArgs: toolCall.args,
              agentRunId: runId,
              userInitiated: false,
            });

          if (policyDecision.outcome === 'deny') {
            const denyMsg = `Policy denied: ${policyDecision.message}`;
            toolResults.push({ callId: toolCall.id, content: denyMsg, isError: true });

            stepNumber++;
            run.toolCallsExecuted = stepNumber;
            const step: AgentRunStep = {
              id: idGen(),
              runId,
              stepNumber,
              toolCallId: toolCall.id,
              toolName: toolCall.name,
              args: toolCall.args,
              result: denyMsg,
              isError: true,
              startedAt: tsGen(),
              completedAt: tsGen(),
            };
            steps.push(step);
            await runStepRepo.put(step);
            continue;
          }

          if (policyDecision.outcome === 'require_user_approval') {
            const approvalAction = `${toolCall.name}: ${JSON.stringify(toolCall.args).slice(0, 200)}`;
            const gatedAction = buildGatedAction(toolCall.id, toolCall.name, toolCall.args);
            let requestId = idGen();

            if (deps.approvalRequestRepo && deps.approvalDecisionRepo) {
              const approvalRequest = await createApprovalRequest(
                {
                  approvalRequestRepo: deps.approvalRequestRepo,
                  approvalDecisionRepo: deps.approvalDecisionRepo,
                  eventBus,
                  idGen,
                  tsGen,
                },
                runId,
                sessionId,
                approvalAction,
                policyDecision.message,
                ['approve', 'deny'],
                gatedAction,
              );
              requestId = approvalRequest.id;
            }

            eventBus.emit({
              eventId: idGen(),
              runId,
              timestamp: tsGen(),
              type: 'approval.requested',
              payload: {
                requestId,
                action: approvalAction,
                reason: policyDecision.message,
                options: ['approve', 'deny'],
                gatedAction,
              },
            });

            paused = true;
            pauseReason = approvalAction;
            run.status = 'waiting_approval';
            await runRepo.put(run);
            eventBus.emit({
              eventId: idGen(),
              runId,
              timestamp: tsGen(),
              type: 'run.paused',
              payload: { runId, reason: approvalAction },
            });
            break;
          }
        }

        // Execute tool handler
        const toolStartedAt = tsGen();
        const toolPerfStart = performance.now();
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'tool.started',
          payload: {
            toolId: registration.manifest.id,
            toolName: toolCall.name,
            args: toolCall.args,
          },
        });

        try {
          const result = await registration.handler.execute(toolCall.args, {
            runId,
            executionId: idGen(),
            workspaceId: deps.activeWorkspaceId ?? null,
                      });
          const resultStr = typeof result === 'string' ? result : JSON.stringify(result);

          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'tool.completed',
            payload: { toolId: registration.manifest.id, toolName: toolCall.name, result, duration: Math.round(performance.now() - toolPerfStart) },
          });

          toolResults.push({ callId: toolCall.id, content: resultStr, isError: false });

          stepNumber++;
          run.toolCallsExecuted = stepNumber;
          const step: AgentRunStep = {
            id: idGen(),
            runId,
            stepNumber,
            toolCallId: toolCall.id,
            toolName: toolCall.name,
            args: toolCall.args,
            result: resultStr,
            isError: false,
            startedAt: toolStartedAt,
            completedAt: tsGen(),
          };
          steps.push(step);
          await runStepRepo.put(step);
          allCompletedToolCallIds.add(toolCall.id);

          // Checkpoint: post-tool-result
          await writeCheckpoint('post_tool_result', iteration, completedCalls, toolResults, streamedMsgId);

          // Check abort after tool execution
          if (deps.abortSignal?.aborted) {
            exitReason = 'cancelled';
            run.status = 'cancelled';
            run.error = 'Run cancelled';
            break;
          }
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : String(err);

          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'tool.failed',
            payload: { toolId: registration.manifest.id, toolName: toolCall.name, error: errorMsg, duration: Math.round(performance.now() - toolPerfStart) },
          });

          toolResults.push({ callId: toolCall.id, content: errorMsg, isError: true });

          stepNumber++;
          run.toolCallsExecuted = stepNumber;
          const step: AgentRunStep = {
            id: idGen(),
            runId,
            stepNumber,
            toolCallId: toolCall.id,
            toolName: toolCall.name,
            args: toolCall.args,
            result: errorMsg,
            isError: true,
            startedAt: toolStartedAt,
            completedAt: tsGen(),
          };
          steps.push(step);
          await runStepRepo.put(step);
          allCompletedToolCallIds.add(toolCall.id);

          // Checkpoint: post-tool-result (error case)
          await writeCheckpoint('post_tool_result', iteration, completedCalls, toolResults, streamedMsgId);
        }
      }

      if (run.status === 'cancelled') {
        break;
      }

      if (paused) {
        exitReason = 'paused';
        break;
      }

      // Append assistant message with tool calls to runMessages
      runMessages.push({
        role: 'assistant',
        content: streamedText,
        toolCalls: completedCalls.map((tc) => ({ id: tc.id, name: tc.name, args: tc.args })),
      });

      // Append tool results message
      runMessages.push({
        role: 'tool_result',
        content: '',
        toolResults: toolResults.map((tr) => ({ callId: tr.callId, content: tr.content })),
      });

      // Continue loop — tool results feed back to the LLM
    }

    // Checkpoint: pre-completion
    if (exitReason === 'completed') {
      await writeCheckpoint('pre_completion', 0, [], [], null);
    }

    // Handle post-loop state based on exit reason
    if (run.status === 'cancelled') {
      run.completedAt = tsGen();
      await runRepo.put(run);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'run.cancelled',
        payload: { runId, reason: run.error ?? 'Cancelled' },
      });
    } else if (run.status === 'running' && !paused) {
      if (exitReason === 'max_iterations') {
        run.status = 'failed';
        run.error = 'Max loop iterations exceeded';
        run.completedAt = tsGen();
        await runRepo.put(run);
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'run.failed',
          payload: {
            error: 'Max loop iterations exceeded',
            recoverable: false,
            partialResults: steps.length > 0,
          },
        });
      } else {
        // exitReason === 'completed': LLM returned end_turn or no tool calls
        run.status = 'completed';
        run.completedAt = tsGen();
        await runRepo.put(run);
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'run.completed',
          payload: {
            summary: `Run completed with ${stepNumber} tool calls`,
            toolCallsExecuted: stepNumber,
            duration: Math.round(performance.now() - runPerfStart),
          },
        });
      }
    } else {
      await runRepo.put(run);
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    run.status = 'failed';
    run.error = errorMsg;
    run.completedAt = tsGen();
    await runRepo.put(run);
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'run.failed',
      payload: { error: errorMsg, recoverable: false, partialResults: steps.length > 0 },
    });
  }

  return { run, steps, paused, pauseReason };
}

/**
 * Resume a run from a persisted checkpoint. Creates a new AgentRun with trigger 'recovery',
 * restores system prompt and accumulated messages from the checkpoint, and re-enters
 * the agent loop from the checkpoint's iteration.
 */
export async function executeRunFromCheckpoint(
  deps: AgentRuntimeEngineDeps,
  sessionId: UUIDv7,
  checkpoint: RunCheckpoint,
  predecessorRunId: UUIDv7,
  trigger: RunTrigger = 'recovery',
  bypassApprovalToolCallIds: Set<string> = new Set(),
  deniedToolCallIds: Set<string> = new Set(),
): Promise<RunResult> {
  // Validate checkpoint consistency before proceeding
  const validation = validateCheckpointConsistency(checkpoint);
  if (!validation.valid) {
    throw new Error(`Checkpoint consistency violation: ${validation.reason}`);
  }

  const {
    runRepo,
    runStepRepo,
    messageRepo,
    llmProvider,
    eventBus,
    toolRegistry,
    agentState,
    idGen,
    tsGen,
  } = deps;

  const maxIterations = deps.maxLoopIterations ?? 100;
  const runId = idGen();
  const startedAt = tsGen();
  const runPerfStart = performance.now();

  // Create and persist a new recovery/approval-response run
  const run: AgentRun = {
    id: runId,
    sessionId,
    trigger,
    status: 'running',
    startedAt,
    completedAt: null,
    toolCallsExecuted: 0,
    error: null,
    predecessorRunId,
    retriedFromRunId: null,
  };
  validateRunLineage(run);
  await runRepo.put(run);

  // Emit run.created with predecessor link
  eventBus.emit({
    eventId: idGen(),
    runId,
    timestamp: tsGen(),
    type: 'run.created',
    payload: { sessionId, trigger, predecessorRunId },
  });

  const steps: AgentRunStep[] = [];
  let stepNumber = 0;
  let paused = false;
  let pauseReason: string | undefined;
  // Seed completed tool call IDs from predecessor checkpoint for audit trail
  const allCompletedToolCallIds = new Set<string>(checkpoint.completedToolCallIds ?? []);

  // Build sensitive patterns for thinking sanitization
  const sensitivePatterns: string[] = [];
  if (agentState.policySet) {
    sensitivePatterns.push(JSON.stringify(agentState.policySet.memoryAcceptanceThresholds));
  }

  const thinkingEmitter = createThinkingSummaryEmitter({
    eventBus,
    runId,
    idGen,
    tsGen,
    sensitivePatterns,
  });

  // Restore state from checkpoint instead of building fresh context
  const systemPrompt = checkpoint.systemPrompt;
  const runMessages: NormalizedMessage[] = [...checkpoint.accumulatedRunMessages];
  const activeObjective = checkpoint.activeObjective;

  // Build tool definitions from registry
  const tools = buildToolDefinitions(toolRegistry);

  let exitReason: 'completed' | 'paused' | 'max_iterations' | 'cancelled' = 'max_iterations';

  async function writeCheckpoint(
    phase: CheckpointPhase,
    iteration: number,
    pendingToolCalls: ToolCallRequest[],
    completedToolResults: ToolCallResult[],
    lastAssistantMsgId: UUIDv7 | null,
  ): Promise<void> {
    if (!deps.checkpointWriter) return;
    const cp: RunCheckpoint = {
      id: idGen(),
      runId,
      sessionId,
      phase,
      iteration,
      lastUserMessageId: null,
      lastAssistantMessageId: lastAssistantMsgId,
      pendingToolCalls,
      completedToolResults,
      completedToolCallIds: [...allCompletedToolCallIds],
      accumulatedRunMessages: [...runMessages],
      systemPrompt,
      activeObjective,
      createdAt: tsGen(),
    };
    await deps.checkpointWriter.put(cp);
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'run.checkpoint',
      payload: { runId, checkpointId: cp.id, phase, iteration },
    });
  }

  // Start from the checkpoint's iteration
  const startIteration = checkpoint.iteration;

  // If resuming from post_tool_calls_received (e.g. after approval), skip the LLM call
  // on the first iteration and go directly to tool execution with the pending tool calls.
  let skipLlmOnFirstIteration = false;
  let restoredToolCalls: ToolCallRequest[] = [];
  if (checkpoint.phase === 'post_tool_calls_received' && checkpoint.pendingToolCalls.length > 0) {
    skipLlmOnFirstIteration = true;
    restoredToolCalls = [...checkpoint.pendingToolCalls];
  }

  try {
    for (let iteration = startIteration; iteration < maxIterations; iteration++) {
      if (deps.abortSignal?.aborted) {
        exitReason = 'cancelled';
        run.status = 'cancelled';
        run.error = 'Run cancelled';
        break;
      }

      // When resuming from post_tool_calls_received, skip the LLM call on the first iteration
      // and jump directly to tool execution with the restored pending tool calls.
      if (skipLlmOnFirstIteration) {
        skipLlmOnFirstIteration = false;

        const completedCalls = restoredToolCalls;
        restoredToolCalls = [];

        await writeCheckpoint('post_tool_calls_received', iteration, completedCalls, [], null);

        const toolResults: ToolCallResult[] = [];

        for (const toolCall of completedCalls) {
          if (paused) break;

          if (allCompletedToolCallIds.has(toolCall.id)) {
            const skipMsg = `Replay protection: tool call ${toolCall.id} already executed, skipping`;
            toolResults.push({ callId: toolCall.id, content: skipMsg, isError: false });
            eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.completed', payload: { toolId: 'replay-skipped', toolName: toolCall.name, result: skipMsg, duration: 0 } });
            continue;
          }

          if (deniedToolCallIds.has(toolCall.id)) {
            const denyMsg = 'The user denied execution of this command. Acknowledge the denial and inform the user.';
            toolResults.push({ callId: toolCall.id, content: denyMsg, isError: true });
            stepNumber++;
            run.toolCallsExecuted = stepNumber;
            const step: AgentRunStep = { id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name, args: toolCall.args, result: denyMsg, isError: true, startedAt: tsGen(), completedAt: tsGen() };
            steps.push(step);
            await runStepRepo.put(step);
            allCompletedToolCallIds.add(toolCall.id);
            eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.completed', payload: { toolId: 'user-denied', toolName: toolCall.name, result: denyMsg, duration: 0 } });
            continue;
          }

          const registration = toolRegistry.resolveByName(toolCall.name);
          if (!registration) {
            toolResults.push({ callId: toolCall.id, content: `Tool "${toolCall.name}" not found`, isError: true });
            stepNumber++;
            run.toolCallsExecuted = stepNumber;
            const step: AgentRunStep = { id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name, args: toolCall.args, result: `Tool "${toolCall.name}" not found`, isError: true, startedAt: tsGen(), completedAt: tsGen() };
            steps.push(step);
            await runStepRepo.put(step);
            continue;
          }

          if (deps.policyEngine) {
            const policyDecision = evaluateDomainToolPolicy(deps.policyEngine, toolCall.name, toolCall.args, runId, deps.runtimeCapabilities?.bridgeConnected)
              ?? deps.policyEngine.evaluate('tool.execute', { toolName: toolCall.name, toolArgs: toolCall.args, agentRunId: runId, userInitiated: false });
            if (policyDecision.outcome === 'deny') {
              const denyMsg = `Policy denied: ${policyDecision.message}`;
              toolResults.push({ callId: toolCall.id, content: denyMsg, isError: true });
              stepNumber++;
              run.toolCallsExecuted = stepNumber;
              const step: AgentRunStep = { id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name, args: toolCall.args, result: denyMsg, isError: true, startedAt: tsGen(), completedAt: tsGen() };
              steps.push(step);
              await runStepRepo.put(step);
              continue;
            }

            if (policyDecision.outcome === 'require_user_approval' && !bypassApprovalToolCallIds.has(toolCall.id)) {
              const approvalAction = `${toolCall.name}: ${JSON.stringify(toolCall.args).slice(0, 200)}`;
              const gatedAction = buildGatedAction(toolCall.id, toolCall.name, toolCall.args);
              let requestId = idGen();
              if (deps.approvalRequestRepo && deps.approvalDecisionRepo) {
                const approvalRequest = await createApprovalRequest(
                  { approvalRequestRepo: deps.approvalRequestRepo, approvalDecisionRepo: deps.approvalDecisionRepo, eventBus, idGen, tsGen },
                  runId, sessionId, approvalAction, policyDecision.message, ['approve', 'deny'],
                  gatedAction,
                );
                requestId = approvalRequest.id;
              }
              eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'approval.requested', payload: { requestId, action: approvalAction, reason: policyDecision.message, options: ['approve', 'deny'], gatedAction } });
              paused = true;
              pauseReason = approvalAction;
              run.status = 'waiting_approval';
              await runRepo.put(run);
              eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'run.paused', payload: { runId, reason: approvalAction } });
              break;
            }
          }

          const toolStartedAt = tsGen();
          const toolPerfStart = performance.now();
          eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.started', payload: { toolId: registration.manifest.id, toolName: toolCall.name, args: toolCall.args } });

          try {
            const result = await registration.handler.execute(toolCall.args, { runId, executionId: idGen(), policySet: agentState.policySet ?? null, predecessorRunId, workspaceId: deps.activeWorkspaceId ?? null });
            const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
            eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.completed', payload: { toolId: registration.manifest.id, toolName: toolCall.name, result, duration: Math.round(performance.now() - toolPerfStart) } });
            toolResults.push({ callId: toolCall.id, content: resultStr, isError: false });
            stepNumber++;
            run.toolCallsExecuted = stepNumber;
            const step: AgentRunStep = { id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name, args: toolCall.args, result: resultStr, isError: false, startedAt: toolStartedAt, completedAt: tsGen() };
            steps.push(step);
            await runStepRepo.put(step);
            allCompletedToolCallIds.add(toolCall.id);
            await writeCheckpoint('post_tool_result', iteration, completedCalls, toolResults, null);
            if (deps.abortSignal?.aborted) { exitReason = 'cancelled'; run.status = 'cancelled'; run.error = 'Run cancelled'; break; }
          } catch (err) {
            const errorMsg = err instanceof Error ? err.message : String(err);
            eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.failed', payload: { toolId: registration.manifest.id, toolName: toolCall.name, error: errorMsg, duration: Math.round(performance.now() - toolPerfStart) } });
            toolResults.push({ callId: toolCall.id, content: errorMsg, isError: true });
            stepNumber++;
            run.toolCallsExecuted = stepNumber;
            const step: AgentRunStep = { id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name, args: toolCall.args, result: errorMsg, isError: true, startedAt: toolStartedAt, completedAt: tsGen() };
            steps.push(step);
            await runStepRepo.put(step);
            allCompletedToolCallIds.add(toolCall.id);
            await writeCheckpoint('post_tool_result', iteration, completedCalls, toolResults, null);
          }
        }

        if (run.status === 'cancelled') break;
        if (paused) { exitReason = 'paused'; break; }

        // Feed tool results back to LLM for next iteration
        runMessages.push({
          role: 'assistant',
          content: '',
          toolCalls: completedCalls.map((tc) => ({ id: tc.id, name: tc.name, args: tc.args })),
        });
        runMessages.push({
          role: 'tool_result',
          content: '',
          toolResults: toolResults.map((tr) => ({ callId: tr.callId, content: tr.content })),
        });
        continue;
      }

      await writeCheckpoint('pre_llm_call', iteration, [], [], null);

      thinkingEmitter.emitThinkingStarted();

      let streamedText = '';
      let streamedMsgId: UUIDv7 | null = null;
      let respondStreamStarted = false;

      const inProgressCalls = new Map<string, { name: string; argsJson: string }>();
      const completedCalls: ToolCallRequest[] = [];
      let stopReason: 'end_turn' | 'tool_use' = 'end_turn';

      for await (const chunk of llmProvider.generateResponseStream(systemPrompt, runMessages, tools)) {
        switch (chunk.type) {
          case 'text_delta': {
            if (!respondStreamStarted) {
              respondStreamStarted = true;
              const msg = await createStreamingMessage(messageRepo, sessionId, idGen, tsGen, runId);
              streamedMsgId = msg.id;
              await startStreaming(messageRepo, msg.id, tsGen);
              eventBus.emit({
                eventId: idGen(),
                runId,
                timestamp: tsGen(),
                type: 'assistant.message.started',
                payload: { messageId: msg.id },
              });
            }
            streamedText += chunk.content;
            await appendChunk(messageRepo, streamedMsgId!, chunk.content, tsGen);
            eventBus.emit({
              eventId: idGen(),
              runId,
              timestamp: tsGen(),
              type: 'assistant.message.delta',
              payload: { messageId: streamedMsgId!, content: chunk.content },
            });
            break;
          }
          case 'tool_call_start': {
            inProgressCalls.set(chunk.callId, { name: chunk.name, argsJson: '' });
            break;
          }
          case 'tool_call_delta': {
            const call = inProgressCalls.get(chunk.callId);
            if (call) call.argsJson += chunk.argsFragment;
            break;
          }
          case 'tool_call_end': {
            const call = inProgressCalls.get(chunk.callId);
            if (call) {
              let args: Record<string, unknown> = {};
              try {
                args = JSON.parse(call.argsJson || '{}');
              } catch {
                /* empty */
              }
              completedCalls.push({ id: chunk.callId, name: call.name, args });
              inProgressCalls.delete(chunk.callId);
            }
            break;
          }
          case 'done': {
            stopReason = chunk.stopReason;
            break;
          }
        }
      }

      thinkingEmitter.emitThinkingCompleted();

      if (streamedMsgId) {
        await finalizeMessage(messageRepo, streamedMsgId, 'completed', tsGen);
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'assistant.message.completed',
          payload: { messageId: streamedMsgId, finalContent: streamedText },
        });
      }

      if (stopReason === 'end_turn' || completedCalls.length === 0) {
        exitReason = 'completed';
        break;
      }

      await writeCheckpoint('post_tool_calls_received', iteration, completedCalls, [], streamedMsgId);

      const toolResults: ToolCallResult[] = [];

      for (const toolCall of completedCalls) {
        if (paused) break;

        // Replay guard: skip tool calls already completed in a prior iteration or predecessor run
        if (allCompletedToolCallIds.has(toolCall.id)) {
          const skipMsg = `Replay protection: tool call ${toolCall.id} already executed, skipping`;
          toolResults.push({ callId: toolCall.id, content: skipMsg, isError: false });
          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'tool.completed',
            payload: { toolId: 'replay-skipped', toolName: toolCall.name, result: skipMsg, duration: 0 },
          });
          continue;
        }

        const registration = toolRegistry.resolveByName(toolCall.name);

        if (!registration) {
          toolResults.push({ callId: toolCall.id, content: `Tool "${toolCall.name}" not found`, isError: true });
          stepNumber++;
          run.toolCallsExecuted = stepNumber;
          const step: AgentRunStep = {
            id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name,
            args: toolCall.args, result: `Tool "${toolCall.name}" not found`, isError: true,
            startedAt: tsGen(), completedAt: tsGen(),
          };
          steps.push(step);
          await runStepRepo.put(step);
          continue;
        }

        if (deps.policyEngine) {
          const policyDecision = evaluateDomainToolPolicy(deps.policyEngine, toolCall.name, toolCall.args, runId, deps.runtimeCapabilities?.bridgeConnected)
            ?? deps.policyEngine.evaluate('tool.execute', { toolName: toolCall.name, toolArgs: toolCall.args, agentRunId: runId, userInitiated: false });

          if (policyDecision.outcome === 'deny') {
            const denyMsg = `Policy denied: ${policyDecision.message}`;
            toolResults.push({ callId: toolCall.id, content: denyMsg, isError: true });
            stepNumber++;
            run.toolCallsExecuted = stepNumber;
            const step: AgentRunStep = {
              id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name,
              args: toolCall.args, result: denyMsg, isError: true, startedAt: tsGen(), completedAt: tsGen(),
            };
            steps.push(step);
            await runStepRepo.put(step);
            continue;
          }

          if (policyDecision.outcome === 'require_user_approval' && !bypassApprovalToolCallIds.has(toolCall.id)) {
            const approvalAction = `${toolCall.name}: ${JSON.stringify(toolCall.args).slice(0, 200)}`;
            const gatedAction = buildGatedAction(toolCall.id, toolCall.name, toolCall.args);
            let requestId = idGen();
            if (deps.approvalRequestRepo && deps.approvalDecisionRepo) {
              const approvalRequest = await createApprovalRequest(
                { approvalRequestRepo: deps.approvalRequestRepo, approvalDecisionRepo: deps.approvalDecisionRepo, eventBus, idGen, tsGen },
                runId, sessionId, approvalAction, policyDecision.message, ['approve', 'deny'],
                gatedAction,
              );
              requestId = approvalRequest.id;
            }
            eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'approval.requested', payload: { requestId, action: approvalAction, reason: policyDecision.message, options: ['approve', 'deny'], gatedAction } });
            paused = true;
            pauseReason = approvalAction;
            run.status = 'waiting_approval';
            await runRepo.put(run);
            eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'run.paused', payload: { runId, reason: approvalAction } });
            break;
          }
        }

        const toolStartedAt = tsGen();
        const toolPerfStart = performance.now();
        eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.started', payload: { toolId: registration.manifest.id, toolName: toolCall.name, args: toolCall.args } });

        try {
          const result = await registration.handler.execute(toolCall.args, { runId, executionId: idGen(), policySet: agentState.policySet ?? null, predecessorRunId, workspaceId: deps.activeWorkspaceId ?? null });
          const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
          eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.completed', payload: { toolId: registration.manifest.id, toolName: toolCall.name, result, duration: Math.round(performance.now() - toolPerfStart) } });
          toolResults.push({ callId: toolCall.id, content: resultStr, isError: false });
          stepNumber++;
          run.toolCallsExecuted = stepNumber;
          const step: AgentRunStep = {
            id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name,
            args: toolCall.args, result: resultStr, isError: false, startedAt: toolStartedAt, completedAt: tsGen(),
          };
          steps.push(step);
          await runStepRepo.put(step);
          allCompletedToolCallIds.add(toolCall.id);
          await writeCheckpoint('post_tool_result', iteration, completedCalls, toolResults, streamedMsgId);
          if (deps.abortSignal?.aborted) {
            exitReason = 'cancelled';
            run.status = 'cancelled';
            run.error = 'Run cancelled';
            break;
          }
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : String(err);
          eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'tool.failed', payload: { toolId: registration.manifest.id, toolName: toolCall.name, error: errorMsg, duration: Math.round(performance.now() - toolPerfStart) } });
          toolResults.push({ callId: toolCall.id, content: errorMsg, isError: true });
          stepNumber++;
          run.toolCallsExecuted = stepNumber;
          const step: AgentRunStep = {
            id: idGen(), runId, stepNumber, toolCallId: toolCall.id, toolName: toolCall.name,
            args: toolCall.args, result: errorMsg, isError: true, startedAt: toolStartedAt, completedAt: tsGen(),
          };
          steps.push(step);
          await runStepRepo.put(step);
          allCompletedToolCallIds.add(toolCall.id);
          await writeCheckpoint('post_tool_result', iteration, completedCalls, toolResults, streamedMsgId);
        }
      }

      if (run.status === 'cancelled') break;
      if (paused) { exitReason = 'paused'; break; }

      runMessages.push({
        role: 'assistant',
        content: streamedText,
        toolCalls: completedCalls.map((tc) => ({ id: tc.id, name: tc.name, args: tc.args })),
      });
      runMessages.push({
        role: 'tool_result',
        content: '',
        toolResults: toolResults.map((tr) => ({ callId: tr.callId, content: tr.content })),
      });
    }

    if (exitReason === 'completed') {
      await writeCheckpoint('pre_completion', 0, [], [], null);
    }

    if (run.status === 'cancelled') {
      run.completedAt = tsGen();
      await runRepo.put(run);
      eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'run.cancelled', payload: { runId, reason: run.error ?? 'Cancelled' } });
    } else if (run.status === 'running' && !paused) {
      if (exitReason === 'max_iterations') {
        run.status = 'failed';
        run.error = 'Max loop iterations exceeded';
        run.completedAt = tsGen();
        await runRepo.put(run);
        eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'run.failed', payload: { error: 'Max loop iterations exceeded', recoverable: false, partialResults: steps.length > 0 } });
      } else {
        run.status = 'completed';
        run.completedAt = tsGen();
        await runRepo.put(run);
        eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'run.completed', payload: { summary: `Run completed with ${stepNumber} tool calls`, toolCallsExecuted: stepNumber, duration: Math.round(performance.now() - runPerfStart) } });
      }
    } else {
      await runRepo.put(run);
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    run.status = 'failed';
    run.error = errorMsg;
    run.completedAt = tsGen();
    await runRepo.put(run);
    eventBus.emit({ eventId: idGen(), runId, timestamp: tsGen(), type: 'run.failed', payload: { error: errorMsg, recoverable: false, partialResults: steps.length > 0 } });
  }

  return { run, steps, paused, pauseReason };
}
