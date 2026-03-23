import type {
  UUIDv7,
  IsoDateString,
  AgentRun,
  AgentRunStep,
  RunTrigger,
  AgentDecision,
  ExecutionResult,
  ToolDecision,
  SkillDecision,
  MarketplaceSearchDecision,
  SkillInstallDecision,
  SkillGenerateLocalDecision,
  SkillUpdateLocalDecision,
  SelfModifyDocumentDecision,
  ConversationMessage,
  ConversationCheckpointSummary,
  MemoryCategory,
  MemoryCandidateExtraction,
  ToolExecutionResultEntry,
  SkillExecutionResultEntry,
  MarketplaceSearchResultEntry,
  SkillInstallResult,
  SkillGenerateLocalResult,
  SkillUpdateLocalResult,
  SelfModifyDocumentResult,
  LlmProvider,
  EmbeddingProvider,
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
import { runCompaction } from '@/lib/conversations/compaction-service';
import { acceptAndPersistMemory } from '@/lib/memory/memory-write-service';
import {
  createStreamingMessage,
  startStreaming,
  appendChunk,
  finalizeMessage,
} from '@/lib/conversations/message-service';
import { buildPlannerContext } from './planner-context-builder';
import type { RuntimeCapabilitySnapshot } from './runtime-capability-snapshot';
import { evaluatePolicy } from './policy-engine';
import { createApprovalRequest } from './approval-workflow-service';
import { createThinkingSummaryEmitter } from './thinking-summary-emitter';

const VALID_DECISION_TYPES = new Set<string>([
  'respond',
  'tool',
  'skill',
  'self_modify_document',
  'memory_write',
  'conversation_compact',
  'marketplace_search',
  'skill_install',
  'skill_generate_local',
  'skill_update_local',
  'request_approval',
  'finalize_run',
]);

function validateDecision(d: unknown): d is AgentDecision {
  return (
    typeof d === 'object' &&
    d !== null &&
    'type' in d &&
    VALID_DECISION_TYPES.has((d as { type: string }).type)
  );
}

export interface DecisionHandler {
  handleTool(d: ToolDecision): Promise<ToolExecutionResultEntry>;
  handleSkill(d: SkillDecision): Promise<SkillExecutionResultEntry>;
  handleMarketplaceSearch(d: MarketplaceSearchDecision): Promise<MarketplaceSearchResultEntry>;
  handleSkillInstall(d: SkillInstallDecision): Promise<SkillInstallResult>;
  handleSkillGenerateLocal(d: SkillGenerateLocalDecision): Promise<SkillGenerateLocalResult>;
  handleSkillUpdateLocal(d: SkillUpdateLocalDecision): Promise<SkillUpdateLocalResult>;
  handleSelfModifyDocument(d: SelfModifyDocumentDecision): Promise<SelfModifyDocumentResult>;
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
  decisionHandler: DecisionHandler;
  agentState: AgentStateBundle;
  agentId: UUIDv7;
  toolSummaries: Array<{ id: string; name: string; description: string }>;
  skillSummaries: Array<{
    id: string;
    name: string;
    description: string;
    capabilities: string[];
  }>;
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
  initialDecisions?: AgentDecision[],
): Promise<RunResult> {
  const {
    runRepo,
    runStepRepo,
    messageRepo,
    checkpointRepo,
    memoryRepo,
    llmProvider,
    embeddingProvider,
    eventBus,
    decisionHandler,
    agentState,
    agentId,
    toolSummaries,
    skillSummaries,
    compactionConfig,
    summarizer,
    idGen,
    tsGen,
  } = deps;

  const maxIterations = deps.maxLoopIterations ?? 10;
  const runId = idGen();
  const startedAt = tsGen();

  // Create and persist the run
  const run: AgentRun = {
    id: runId,
    sessionId,
    trigger,
    status: 'running',
    startedAt,
    completedAt: null,
    decisionsExecuted: 0,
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
  let lastSearchWasEmpty = false;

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

  let exitReason: 'finalized' | 'paused' | 'no_more_work' | 'max_iterations' = 'max_iterations';

  try {
    for (let iteration = 0; iteration < maxIterations; iteration++) {
      let decisions: AgentDecision[];

      if (iteration === 0 && initialDecisions && initialDecisions.length > 0) {
        decisions = initialDecisions;
      } else {
        thinkingEmitter.emitThinkingStarted();

        // Build planner context
        const context = buildPlannerContext({
          agentState,
          recentRawMessages: recentMessages,
          checkpointSummaries,
          retrievedMemories,
          toolSummaries,
          skillSummaries,
          activeObjective,
          runtimeCapabilities: deps.runtimeCapabilities,
        });

        // Call LLM
        decisions = await llmProvider.generateDecisions(context);
        thinkingEmitter.emitThinkingCompleted();
      }

      // Validate all decisions
      for (const d of decisions) {
        if (!validateDecision(d)) {
          const errorMsg = `Invalid decision type: ${JSON.stringify((d as { type?: unknown }).type ?? d)}`;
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
          return { run, steps, paused: false };
        }
      }

      let shouldContinueLoop = false;
      let finalized = false;

      // Execute decisions sequentially
      for (const decision of decisions) {
        if (paused || finalized) break;

        // Policy check
        const policyResult = evaluatePolicy(agentState.policySet ?? null, decision);
        if (!policyResult.allowed) {
          continue;
        }

        if (policyResult.requiresApproval && decision.type !== 'request_approval') {
          // Convert to request_approval and persist it
          const approvalAction = `${decision.type}: ${JSON.stringify(decision).slice(0, 200)}`;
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
              decision,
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

          stepNumber++;
          const step: AgentRunStep = {
            id: idGen(),
            runId,
            stepNumber,
            decision: { type: 'request_approval', action: approvalAction, reason: policyResult.reason, options: ['approve', 'deny'] },
            result: { type: 'request_approval', decision: 'pending', resolvedBy: 'user' },
            startedAt: tsGen(),
            completedAt: tsGen(),
          };
          steps.push(step);
          await runStepRepo.put(step);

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

        const result = await dispatchDecision(decision);
        stepNumber++;
        run.decisionsExecuted = stepNumber;

        const step: AgentRunStep = {
          id: idGen(),
          runId,
          stepNumber,
          decision,
          result,
          startedAt: tsGen(),
          completedAt: tsGen(),
        };
        steps.push(step);
        await runStepRepo.put(step);

        if (decision.type === 'finalize_run') {
          finalized = true;
          run.status = 'completed';
          run.completedAt = tsGen();
          await runRepo.put(run);
          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'run.completed',
            payload: {
              summary: `Run completed with ${stepNumber} decisions`,
              decisionsExecuted: stepNumber,
              duration: 0,
            },
          });
        } else if (decision.type === 'request_approval') {
          paused = true;
          pauseReason = decision.action;
          run.status = 'paused';
          eventBus.emit({
            eventId: idGen(),
            runId,
            timestamp: tsGen(),
            type: 'run.paused',
            payload: { runId, reason: decision.action },
          });
          break;
        } else if (
          decision.type === 'tool' ||
          decision.type === 'skill' ||
          decision.type === 'marketplace_search' ||
          decision.type === 'skill_install'
        ) {
          shouldContinueLoop = true;
        }
      }

      if (finalized || paused) {
        exitReason = finalized ? 'finalized' : 'paused';
        break;
      }
      if (!shouldContinueLoop) {
        exitReason = 'no_more_work';
        break;
      }
      // Loop back: tool/skill results feed back to planner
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
          payload: { error: 'Max loop iterations exceeded', recoverable: false, partialResults: steps.length > 0 },
        });
      } else {
        // exitReason === 'no_more_work': LLM returned a non-looping batch (e.g. respond without finalize_run)
        run.status = 'completed';
        run.completedAt = tsGen();
        await runRepo.put(run);
        eventBus.emit({
          eventId: idGen(),
          runId,
          timestamp: tsGen(),
          type: 'run.completed',
          payload: {
            summary: `Run completed with ${stepNumber} decisions`,
            decisionsExecuted: stepNumber,
            duration: 0,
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

  // ─── Decision dispatch ───

  async function dispatchDecision(decision: AgentDecision): Promise<ExecutionResult> {
    switch (decision.type) {
      case 'respond':
        return await handleRespond(decision.content);

      case 'tool':
        return await handleTool(decision);

      case 'skill':
        return await handleSkill(decision);

      case 'memory_write':
        return await handleMemoryWrite(decision);

      case 'conversation_compact':
        return await handleConversationCompact();

      case 'marketplace_search':
        return await handleMarketplaceSearch(decision);

      case 'skill_install':
        return await handleSkillInstall(decision);

      case 'skill_generate_local':
        return await handleSkillGenerateLocal(decision);

      case 'skill_update_local':
        return await handleSkillUpdateLocal(decision);

      case 'self_modify_document':
        return await handleSelfModifyDocument(decision);

      case 'request_approval':
        return handleRequestApproval(decision);

      case 'finalize_run':
        return {
          type: 'finalize_run',
          summary: `Run finalized after ${stepNumber + 1} decisions`,
          totalDecisions: stepNumber + 1,
          totalDuration: 0,
        };
    }
  }

  async function handleRespond(content: string): Promise<ExecutionResult> {
    const msg = await createStreamingMessage(messageRepo, sessionId, idGen, tsGen, runId);
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'assistant.message.started',
      payload: { messageId: msg.id },
    });

    await startStreaming(messageRepo, msg.id, tsGen);
    const chunks = chunkAssistantResponse(content);
    for (const chunk of chunks) {
      await appendChunk(messageRepo, msg.id, chunk, tsGen);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'assistant.message.delta',
        payload: { messageId: msg.id, content: chunk },
      });
    }
    await finalizeMessage(messageRepo, msg.id, 'completed', tsGen);

    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'assistant.message.completed',
      payload: { messageId: msg.id, finalContent: content },
    });

    return { type: 'respond', messageId: msg.id };
  }

  async function handleTool(decision: ToolDecision): Promise<ExecutionResult> {
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'tool.started',
      payload: { toolId: decision.toolId, toolName: decision.toolId, args: decision.args },
    });

    try {
      const result = await decisionHandler.handleTool(decision);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'tool.completed',
        payload: { toolId: decision.toolId, result: result.result, duration: result.duration },
      });
      return result;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'tool.failed',
        payload: { toolId: decision.toolId, error, duration: 0 },
      });
      return { type: 'tool', toolId: decision.toolId, result: null, error, duration: 0 };
    }
  }

  async function handleSkill(decision: SkillDecision): Promise<ExecutionResult> {
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'skill.started',
      payload: { skillId: decision.skillId, skillName: decision.skillId },
    });

    try {
      const result = await decisionHandler.handleSkill(decision);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'skill.completed',
        payload: { skillId: decision.skillId, result: result.result, duration: result.duration },
      });
      return result;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      eventBus.emit({
        eventId: idGen(),
        runId,
        timestamp: tsGen(),
        type: 'skill.failed',
        payload: { skillId: decision.skillId, error, duration: 0 },
      });
      return { type: 'skill', skillId: decision.skillId, result: null, error, duration: 0 };
    }
  }

  async function handleMemoryWrite(
    decision: AgentDecision & { type: 'memory_write' },
  ): Promise<ExecutionResult> {
    const candidate: MemoryCandidateExtraction = {
      sessionId,
      messageId: idGen(),
      category: decision.category,
      content: decision.content,
      confidence: 0.8,
      importance: 0.7,
    };

    const entry = await acceptAndPersistMemory(
      candidate,
      agentId,
      embeddingProvider,
      memoryRepo,
      idGen,
      tsGen,
    );

    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'memory.persisted',
      payload: { memoryId: entry.id, category: decision.category, summary: decision.content.slice(0, 300) },
    });

    return { type: 'memory_write', memoryId: entry.id };
  }

  async function handleConversationCompact(): Promise<ExecutionResult> {
    const result = await runCompaction(
      messageRepo,
      checkpointRepo,
      sessionId,
      compactionConfig,
      summarizer,
      idGen,
      tsGen,
    );

    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'conversation.compacted',
      payload: {
        checkpointId: result.checkpointId ?? '',
        messagesCompacted: result.messagesProcessed,
      },
    });

    return {
      type: 'conversation_compact',
      checkpointId: result.checkpointId ?? ('' as UUIDv7),
      messagesCompacted: result.messagesProcessed,
    };
  }

  async function handleMarketplaceSearch(
    decision: MarketplaceSearchDecision,
  ): Promise<ExecutionResult> {
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'marketplace.search.started',
      payload: { query: decision.query },
    });

    const result = await decisionHandler.handleMarketplaceSearch(decision);
    lastSearchWasEmpty = result.resultCount === 0;

    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'marketplace.search.completed',
      payload: { resultCount: result.resultCount, results: result.results, sourcesSummary: result.sourcesSummary },
    });

    return result;
  }

  async function handleSkillInstall(decision: SkillInstallDecision): Promise<ExecutionResult> {
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'skill.install.started',
      payload: {
        skillId: decision.skillSlug,
        skillName: decision.skillSlug,
        sourceRepositoryId: decision.sourceRepositoryId,
        sourceRepositoryUrl: '',
      },
    });

    const result = await decisionHandler.handleSkillInstall(decision);

    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'skill.install.completed',
      payload: {
        skillId: result.skillId,
        skillName: decision.skillSlug,
        version: result.version,
        sourceRepositoryId: result.sourceRepositoryId,
        sourceRepositoryUrl: result.sourceRepositoryUrl,
      },
    });

    return result;
  }

  async function handleSkillGenerateLocal(
    decision: SkillGenerateLocalDecision,
  ): Promise<ExecutionResult> {
    const fallbackAfterSearch = lastSearchWasEmpty;
    lastSearchWasEmpty = false;

    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'skill.generate.started',
      payload: { description: decision.description, fallbackAfterSearch },
    });

    const result = await decisionHandler.handleSkillGenerateLocal(decision);

    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'skill.generate.completed',
      payload: { skillId: result.skillId, skillName: result.skillName },
    });

    return result;
  }

  async function handleSkillUpdateLocal(
    decision: SkillUpdateLocalDecision,
  ): Promise<ExecutionResult> {
    return await decisionHandler.handleSkillUpdateLocal(decision);
  }

  async function handleSelfModifyDocument(
    decision: SelfModifyDocumentDecision,
  ): Promise<ExecutionResult> {
    return await decisionHandler.handleSelfModifyDocument(decision);
  }

  async function handleRequestApproval(
    decision: AgentDecision & { type: 'request_approval' },
  ): Promise<ExecutionResult> {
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
        decision.action,
        decision.reason,
        decision.options,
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
        action: decision.action,
        reason: decision.reason,
        options: decision.options,
      },
    });

    return { type: 'request_approval', decision: 'pending', resolvedBy: 'user' };
  }
}

function chunkAssistantResponse(content: string): string[] {
  const trimmed = content.trim();
  if (!trimmed) {
    return [''];
  }

  const chunks: string[] = [];
  const maxChunkLength = 24;

  for (let i = 0; i < trimmed.length; i += maxChunkLength) {
    chunks.push(trimmed.slice(i, i + maxChunkLength));
  }

  return chunks;
}
