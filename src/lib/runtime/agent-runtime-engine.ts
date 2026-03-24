import type {
  UUIDv7,
  IsoDateString,
  AgentRun,
  AgentRunStep,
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
import { evaluatePolicy } from './policy-engine';
import { createApprovalRequest } from './approval-workflow-service';
import { createThinkingSummaryEmitter } from './thinking-summary-emitter';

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
  runtimeCapabilities?: RuntimeCapabilitySnapshot;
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

  const maxIterations = deps.maxLoopIterations ?? 50;
  const runId = idGen();
  const startedAt = tsGen();
  const runPerfStart = performance.now();

  // Create and persist the run
  const run: AgentRun = {
    id: runId,
    sessionId,
    trigger,
    status: 'running',
    startedAt,
    completedAt: null,
    toolCallsExecuted: 0,
    error: null,
  };
  await runRepo.put(run);

  // Emit run.created
  eventBus.emit({
    eventId: idGen(),
    runId,
    timestamp: tsGen(),
    type: 'run.created',
    payload: { sessionId, trigger },
  });

  const steps: AgentRunStep[] = [];
  let stepNumber = 0;
  let paused = false;
  let pauseReason: string | undefined;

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

  let exitReason: 'completed' | 'paused' | 'max_iterations' = 'max_iterations';

  try {
    for (let iteration = 0; iteration < maxIterations; iteration++) {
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

      // Execute tool calls
      const toolResults: ToolCallResult[] = [];

      for (const toolCall of completedCalls) {
        if (paused) break;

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

        // Policy check
        const policyResult = evaluatePolicy(agentState.policySet ?? null, {
          name: toolCall.name,
          args: toolCall.args,
        });

        if (!policyResult.allowed) {
          const denyMsg = `Policy denied: ${policyResult.reason}`;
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

        if (policyResult.requiresApproval) {
          const approvalAction = `${toolCall.name}: ${JSON.stringify(toolCall.args).slice(0, 200)}`;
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
              policyResult.reason,
              ['approve', 'deny'],
              null,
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
              reason: policyResult.reason,
              options: ['approve', 'deny'],
            },
          });

          paused = true;
          pauseReason = approvalAction;
          run.status = 'paused';
          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'run.paused',
            payload: { runId, reason: approvalAction },
          });
          break;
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
            policySet: agentState.policySet ?? null,
          });
          const resultStr = typeof result === 'string' ? result : JSON.stringify(result);

          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'tool.completed',
            payload: { toolId: registration.manifest.id, result, duration: Math.round(performance.now() - toolPerfStart) },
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
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : String(err);

          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'tool.failed',
            payload: { toolId: registration.manifest.id, error: errorMsg, duration: Math.round(performance.now() - toolPerfStart) },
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
        }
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

    // Handle post-loop state based on exit reason
    if (run.status === 'running' && !paused) {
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
