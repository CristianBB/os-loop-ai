import { describe, it, expect } from 'vitest';
import { executeRunFromCheckpoint } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunCheckpointRepository } from '@/lib/db/repositories/interfaces';
import type {
  RuntimeEvent,
  UUIDv7,
  IsoDateString,
  LlmResponse,
  RunCheckpoint,
} from '@/types';

class StubCheckpointWriter implements RunCheckpointRepository {
  items = new Map<string, RunCheckpoint>();
  async get(id: string) { return this.items.get(id); }
  async getAll() { return [...this.items.values()]; }
  async put(item: RunCheckpoint) { this.items.set(item.id, item); return item.id; }
  async bulkPut(items: RunCheckpoint[]) { items.forEach((i) => this.items.set(i.id, i)); return items.map((i) => i.id); }
  async delete(id: string) { this.items.delete(id); }
  async count() { return this.items.size; }
  async clear() { this.items.clear(); }
  async getByRunId(runId: string) { return [...this.items.values()].filter((c) => c.runId === runId); }
  async getLatestByRunId(runId: string) { const items = await this.getByRunId(runId); return items[items.length - 1]; }
  async getBySessionId(sessionId: string) { return [...this.items.values()].filter((c) => c.sessionId === sessionId); }
  async getByPhase(phase: string) { return [...this.items.values()].filter((c) => c.phase === phase); }
  async deleteByRunId(runId: string) { for (const [k, v] of this.items) { if (v.runId === runId) this.items.delete(k); } }
}
import {
  makeAgentStateBundle,
  makePolicySet,
  makeTextResponse,
  makeToolCallResponse,
  makeToolCallRequest,
  makeStubToolHandler,
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
  StubMemoryEntryRepository,
  StubApprovalRequestRepository,
  StubApprovalDecisionRepository,
  StubLlmProvider,
  StubEmbeddingProvider,
  createStubToolRegistry,
  makeSequentialIdGen,
  makeTimestampGen,
  makeUnifiedPolicyEngine,
} from './runtime-test-helpers';

const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;
const AGENT_ID = '01942e8f-8e3a-7000-8000-000000000200' as UUIDv7;
const PREDECESSOR_RUN_ID = '01942e8f-8e3a-7000-8000-000000000300' as UUIDv7;

function makeDeps(
  responses: LlmResponse[],
  overrides: Partial<AgentRuntimeEngineDeps> = {},
): {
  deps: AgentRuntimeEngineDeps;
  events: RuntimeEvent[];
  runRepo: StubAgentRunRepository;
  runStepRepo: StubAgentRunStepRepository;
  messageRepo: StubConversationMessageRepository;
  llmProvider: StubLlmProvider;
  bus: RuntimeEventBus;
  toolRegistry: ReturnType<typeof createStubToolRegistry>;
} {
  const idGen = makeSequentialIdGen();
  const tsGen = makeTimestampGen();
  const runRepo = new StubAgentRunRepository();
  const runStepRepo = new StubAgentRunStepRepository();
  const messageRepo = new StubConversationMessageRepository();
  const checkpointRepo = new StubCheckpointSummaryRepository();
  const memoryRepo = new StubMemoryEntryRepository();
  const llmProvider = new StubLlmProvider(responses);
  const embeddingProvider = new StubEmbeddingProvider();
  const toolRegistry = createStubToolRegistry();
  const events: RuntimeEvent[] = [];
  const bus = createRuntimeEventBus({ idGen, tsGen, eventLogRepo: { get: async () => undefined, getAll: async () => [], put: async (e: { id: string }) => e.id, bulkPut: async (es: Array<{ id: string }>) => es.map((e) => e.id), delete: async () => {}, count: async () => 0, clear: async () => {}, getByRunId: async () => [], getByType: async () => [], getByTimeRange: async () => [] } });
  bus.subscribeAll((e) => events.push(e));

  const agentState = overrides.agentState ?? makeAgentStateBundle();
  const policyEngine = overrides.policyEngine ?? makeUnifiedPolicyEngine(agentState, bus);

  const deps: AgentRuntimeEngineDeps = {
    runRepo,
    runStepRepo,
    messageRepo,
    checkpointRepo,
    memoryRepo,
    llmProvider,
    embeddingProvider,
    eventBus: bus,
    toolRegistry,
    agentState,
    agentId: AGENT_ID,
    policyEngine,
    compactionConfig: { maxMessages: 40, preserveRecentCount: 10 },
    summarizer: async () => ({
      turnRangeStart: 0, turnRangeEnd: 0, summary: '',
      goals: [], unresolvedItems: [], learnedPreferences: [],
      referencedTools: [], referencedSkills: [], extractedMemoryCandidates: [],
    }),
    idGen,
    tsGen,
    ...overrides,
  };

  return { deps, events, runRepo, runStepRepo, messageRepo, llmProvider, bus, toolRegistry };
}

function makeCheckpoint(overrides: Partial<RunCheckpoint> = {}): RunCheckpoint {
  return {
    id: '01942e8f-8e3a-7000-8000-000000009000' as UUIDv7,
    runId: PREDECESSOR_RUN_ID,
    sessionId: SESSION_ID,
    phase: 'pre_llm_call',
    iteration: 2,
    lastUserMessageId: null,
    lastAssistantMessageId: null,
    pendingToolCalls: [],
    completedToolResults: [],
    completedToolCallIds: [],
    accumulatedRunMessages: [
      { role: 'user', content: 'Help me analyze data' },
      { role: 'assistant', content: 'I will use the search tool.', toolCalls: [{ id: 'call_1', name: 'search', args: { q: 'data' } }] },
      { role: 'tool_result', content: '', toolResults: [{ callId: 'call_1', content: 'Found data.' }] },
    ],
    systemPrompt: 'You are a helpful AI assistant.',
    activeObjective: 'Analyze the data',
    createdAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('executeRunFromCheckpoint', () => {
  it('resumes from pre_llm_call checkpoint and completes when LLM returns end_turn', async () => {
    const { deps, events, runRepo } = makeDeps([
      makeTextResponse('Here is your analysis result.'),
    ]);

    const result = await executeRunFromCheckpoint(
      deps,
      SESSION_ID,
      makeCheckpoint({ phase: 'pre_llm_call', iteration: 2 }),
      PREDECESSOR_RUN_ID,
    );

    expect(result.run.status).toBe('completed');
    expect(result.run.trigger).toBe('recovery');
    expect(result.paused).toBe(false);

    // Check run.created event includes predecessorRunId
    const createdEvent = events.find((e) => e.type === 'run.created');
    expect(createdEvent).toBeDefined();
    expect((createdEvent!.payload as { predecessorRunId?: string }).predecessorRunId).toBe(PREDECESSOR_RUN_ID);

    // run.completed event should exist
    const completedEvent = events.find((e) => e.type === 'run.completed');
    expect(completedEvent).toBeDefined();

    // Run should be persisted
    const runs = await runRepo.getAll();
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('completed');
  });

  it('resumes from post_tool_result checkpoint and executes further tool calls', async () => {
    const { deps, events, runStepRepo, toolRegistry } = makeDeps([
      makeToolCallResponse([makeToolCallRequest('analyze', { data: 'test' })]),
      makeTextResponse('Analysis complete.'),
    ]);

    toolRegistry.register(makeStubToolHandler('analyze', { result: 'done' }));

    const result = await executeRunFromCheckpoint(
      deps,
      SESSION_ID,
      makeCheckpoint({ phase: 'post_tool_result', iteration: 3 }),
      PREDECESSOR_RUN_ID,
    );

    expect(result.run.status).toBe('completed');
    expect(result.steps.length).toBe(1);
    expect(result.steps[0].toolName).toBe('analyze');

    // Tool events should be emitted
    const toolStarted = events.filter((e) => e.type === 'tool.started');
    expect(toolStarted).toHaveLength(1);
    const toolCompleted = events.filter((e) => e.type === 'tool.completed');
    expect(toolCompleted).toHaveLength(1);
  });

  it('handles abort signal during resumed run', async () => {
    const abortController = new AbortController();
    abortController.abort(); // Pre-abort

    const { deps } = makeDeps([makeTextResponse('Should not reach')]);

    const result = await executeRunFromCheckpoint(
      { ...deps, abortSignal: abortController.signal },
      SESSION_ID,
      makeCheckpoint(),
      PREDECESSOR_RUN_ID,
    );

    expect(result.run.status).toBe('cancelled');
    expect(result.run.error).toBe('Run cancelled');
  });

  it('creates run with trigger "recovery" and predecessor link', async () => {
    const { deps, events } = makeDeps([makeTextResponse('Done')]);

    const result = await executeRunFromCheckpoint(
      deps,
      SESSION_ID,
      makeCheckpoint(),
      PREDECESSOR_RUN_ID,
    );

    expect(result.run.trigger).toBe('recovery');

    const createdEvent = events.find((e) => e.type === 'run.created');
    const payload = createdEvent!.payload as { sessionId: string; trigger: string; predecessorRunId?: string };
    expect(payload.trigger).toBe('recovery');
    expect(payload.predecessorRunId).toBe(PREDECESSOR_RUN_ID);
  });

  it('restores systemPrompt and messages from checkpoint', async () => {
    const checkpoint = makeCheckpoint({
      systemPrompt: 'Custom system prompt for recovery.',
      accumulatedRunMessages: [
        { role: 'user', content: 'Custom user message' },
      ],
    });

    const { deps, llmProvider } = makeDeps([makeTextResponse('Recovered')]);

    await executeRunFromCheckpoint(deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID);

    expect(llmProvider.capturedSystemPrompt).toBe('Custom system prompt for recovery.');
    expect(llmProvider.capturedMessages[0]).toEqual([
      { role: 'user', content: 'Custom user message' },
    ]);
  });

  it('checkpoints written during resumed run include completedToolCallIds seeded from predecessor', async () => {
    const cpWriter = new StubCheckpointWriter();
    const { deps, toolRegistry } = makeDeps([
      makeToolCallResponse([makeToolCallRequest('analyze', { data: 'test' })]),
      makeTextResponse('Done.'),
    ], { checkpointWriter: cpWriter });

    toolRegistry.register(makeStubToolHandler('analyze', { result: 'ok' }));

    const checkpoint = makeCheckpoint({
      phase: 'pre_llm_call',
      iteration: 0,
      completedToolCallIds: ['call_from_predecessor'],
    });

    await executeRunFromCheckpoint(deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID);

    // Get all checkpoints written by the resumed run
    const written = cpWriter.getAll();
    const allCheckpoints = await written;
    expect(allCheckpoints.length).toBeGreaterThan(0);

    // The post_tool_result checkpoint should include both predecessor and new call IDs
    const postToolCp = allCheckpoints.find((c) => c.phase === 'post_tool_result');
    expect(postToolCp).toBeDefined();
    expect(postToolCp!.completedToolCallIds).toContain('call_from_predecessor');
    // The new tool call ID is LLM-generated, so just check it has more than predecessor
    expect(postToolCp!.completedToolCallIds.length).toBeGreaterThan(1);
  });

  it('run record has predecessorRunId set', async () => {
    const { deps, runRepo } = makeDeps([makeTextResponse('Done')]);

    const result = await executeRunFromCheckpoint(
      deps, SESSION_ID, makeCheckpoint(), PREDECESSOR_RUN_ID,
    );

    expect(result.run.predecessorRunId).toBe(PREDECESSOR_RUN_ID);
    expect(result.run.retriedFromRunId).toBeNull();

    const runs = await runRepo.getAll();
    expect(runs[0].predecessorRunId).toBe(PREDECESSOR_RUN_ID);
  });

  describe('resume from post_tool_calls_received (approval re-entry)', () => {
    it('executes pending tool calls without calling LLM first', async () => {
      const { deps, events, runStepRepo, toolRegistry, llmProvider } = makeDeps([
        // This LLM response is for the second iteration (after tools execute)
        makeTextResponse('Completed after approval.'),
      ]);

      toolRegistry.register(makeStubToolHandler('self_modify', { modified: true }));

      const checkpoint = makeCheckpoint({
        phase: 'post_tool_calls_received',
        iteration: 1,
        pendingToolCalls: [
          { id: 'call_gated_1', name: 'self_modify', args: { documentType: 'user_model' } },
        ],
        completedToolCallIds: ['call_previous'],
      });

      const result = await executeRunFromCheckpoint(
        deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID,
      );

      expect(result.run.status).toBe('completed');
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].toolName).toBe('self_modify');
      expect(result.steps[0].toolCallId).toBe('call_gated_1');

      // LLM should have been called exactly once (for the second iteration, not the first)
      expect(llmProvider.capturedMessages).toHaveLength(1);

      // Tool events should be emitted
      const toolStarted = events.filter(e => e.type === 'tool.started');
      expect(toolStarted).toHaveLength(1);
    });

    it('continues the agentic loop after executing restored tool calls', async () => {
      const { deps, toolRegistry, llmProvider } = makeDeps([
        // After tool execution, LLM makes another tool call, then completes
        makeToolCallResponse([makeToolCallRequest('search', { q: 'follow-up' }, 'call_follow')]),
        makeTextResponse('All done.'),
      ]);

      toolRegistry.register(makeStubToolHandler('self_modify', { modified: true }));
      toolRegistry.register(makeStubToolHandler('search', { results: ['found'] }));

      const checkpoint = makeCheckpoint({
        phase: 'post_tool_calls_received',
        iteration: 0,
        pendingToolCalls: [
          { id: 'call_gated_1', name: 'self_modify', args: {} },
        ],
      });

      const result = await executeRunFromCheckpoint(
        deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID,
      );

      expect(result.run.status).toBe('completed');
      expect(result.steps).toHaveLength(2);
      expect(result.steps[0].toolName).toBe('self_modify');
      expect(result.steps[1].toolName).toBe('search');

      // LLM called twice: once after restored tool, once after search
      expect(llmProvider.capturedMessages).toHaveLength(2);
    });

    it('uses approval_response trigger when specified', async () => {
      const { deps, events } = makeDeps([makeTextResponse('Done')]);

      const checkpoint = makeCheckpoint({
        phase: 'post_tool_calls_received',
        iteration: 0,
        pendingToolCalls: [
          { id: 'call_gated_1', name: 'missing_tool', args: {} },
        ],
      });

      const result = await executeRunFromCheckpoint(
        deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID,
        'approval_response',
      );

      expect(result.run.trigger).toBe('approval_response');

      const createdEvent = events.find(e => e.type === 'run.created');
      expect((createdEvent!.payload as { trigger: string }).trigger).toBe('approval_response');
    });

    it('bypassApprovalToolCallIds prevents re-gating of approved tool calls', async () => {
      const { deps, toolRegistry } = makeDeps([
        makeTextResponse('Done after approval.'),
      ], {
        agentState: makeAgentStateBundle({
          policySet: makePolicySet({
            toolApprovalRequirements: { self_modify: { requiresApproval: true, reason: 'Needs approval' } },
          }),
        }),
      });

      toolRegistry.register(makeStubToolHandler('self_modify', { modified: true }));

      const checkpoint = makeCheckpoint({
        phase: 'post_tool_calls_received',
        iteration: 0,
        pendingToolCalls: [
          { id: 'call_gated_1', name: 'self_modify', args: {} },
        ],
      });

      // Without bypass, the tool would be re-gated. With bypass, it executes.
      const result = await executeRunFromCheckpoint(
        deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID,
        'approval_response',
        new Set(['call_gated_1']),
      );

      expect(result.run.status).toBe('completed');
      expect(result.paused).toBe(false);
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].toolName).toBe('self_modify');
    });

    it('replay guard still prevents double-execution of already-completed tool calls', async () => {
      const { deps, runStepRepo, toolRegistry } = makeDeps([
        makeTextResponse('Done.'),
      ]);

      let toolExecutionCount = 0;
      const handler = makeStubToolHandler('self_modify', { ok: true });
      const origExec = handler.execute.bind(handler);
      handler.execute = async (...args: Parameters<typeof handler.execute>) => {
        toolExecutionCount++;
        return origExec(...args);
      };
      toolRegistry.register(handler);

      const checkpoint = makeCheckpoint({
        phase: 'post_tool_calls_received',
        iteration: 0,
        pendingToolCalls: [
          { id: 'call_already_done', name: 'self_modify', args: {} },
        ],
        completedToolCallIds: ['call_already_done'],
      });

      const result = await executeRunFromCheckpoint(
        deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID,
      );

      expect(result.run.status).toBe('completed');
      expect(toolExecutionCount).toBe(0); // Not re-executed
      const allSteps = await runStepRepo.getAll();
      expect(allSteps).toHaveLength(0);
    });
  });

  describe('replay guard — duplicate tool execution prevention', () => {
    it('skips tool call whose ID is already in completedToolCallIds from checkpoint', async () => {
      const duplicateCallId = 'call_already_done';
      const { deps, events, runStepRepo, toolRegistry } = makeDeps([
        // LLM returns a tool call whose ID matches one from the checkpoint
        makeToolCallResponse([makeToolCallRequest('search', { q: 'test' }, duplicateCallId)]),
        makeTextResponse('Final answer.'),
      ]);

      toolRegistry.register(makeStubToolHandler('search', { results: [] }));

      const checkpoint = makeCheckpoint({
        phase: 'pre_llm_call',
        iteration: 0,
        completedToolCallIds: [duplicateCallId],
      });

      const result = await executeRunFromCheckpoint(deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID);

      expect(result.run.status).toBe('completed');

      // Tool handler should NOT have been called — no step recorded
      const allSteps = await runStepRepo.getAll();
      expect(allSteps).toHaveLength(0);

      // A tool.completed event should be emitted with replay-skipped marker
      const toolCompletedEvents = events.filter((e) => e.type === 'tool.completed');
      expect(toolCompletedEvents.length).toBeGreaterThanOrEqual(1);
      const skipEvent = toolCompletedEvents.find(
        (e) => (e.payload as { toolId: string }).toolId === 'replay-skipped',
      );
      expect(skipEvent).toBeDefined();
    });

    it('does not skip tool calls with new IDs during resumed run', async () => {
      const { deps, runStepRepo, toolRegistry } = makeDeps([
        makeToolCallResponse([makeToolCallRequest('search', { q: 'new' }, 'call_new')]),
        makeTextResponse('Done.'),
      ]);

      toolRegistry.register(makeStubToolHandler('search', { results: ['found'] }));

      const checkpoint = makeCheckpoint({
        phase: 'pre_llm_call',
        iteration: 0,
        completedToolCallIds: ['call_old_predecessor'],
      });

      const result = await executeRunFromCheckpoint(deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID);

      expect(result.run.status).toBe('completed');
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].toolName).toBe('search');

      const allSteps = await runStepRepo.getAll();
      expect(allSteps).toHaveLength(1);
    });

    it('skipped duplicate produces a tool result for the LLM without side effects', async () => {
      const duplicateCallId = 'call_dup';
      let toolExecutionCount = 0;

      const { deps, toolRegistry } = makeDeps([
        makeToolCallResponse([makeToolCallRequest('counter', {}, duplicateCallId)]),
        makeTextResponse('OK'),
      ]);

      const counterTool = makeStubToolHandler('counter', 'counted');
      const originalExecute = counterTool.execute.bind(counterTool);
      counterTool.execute = async (...args: Parameters<typeof counterTool.execute>) => {
        toolExecutionCount++;
        return originalExecute(...args);
      };
      toolRegistry.register(counterTool);

      const checkpoint = makeCheckpoint({
        phase: 'pre_llm_call',
        iteration: 0,
        completedToolCallIds: [duplicateCallId],
      });

      const result = await executeRunFromCheckpoint(deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID);

      expect(result.run.status).toBe('completed');
      // Tool handler must NOT have been invoked
      expect(toolExecutionCount).toBe(0);
    });
  });

  describe('gatedAction data in approval request', () => {
    it('stores toolCallId, toolName, and args in approval request gatedAction', async () => {
      const approvalRequestRepo = new StubApprovalRequestRepository();
      const approvalDecisionRepo = new StubApprovalDecisionRepository();

      const { deps, toolRegistry } = makeDeps([], {
        approvalRequestRepo,
        approvalDecisionRepo,
        agentState: makeAgentStateBundle({
          policySet: makePolicySet({
            toolApprovalRequirements: { risky_tool: { requiresApproval: true, reason: 'Dangerous action' } },
          }),
        }),
      });

      toolRegistry.register(makeStubToolHandler('risky_tool', { done: true }));

      const checkpoint = makeCheckpoint({
        phase: 'post_tool_calls_received',
        iteration: 0,
        pendingToolCalls: [
          { id: 'call_risky_1', name: 'risky_tool', args: { target: 'production' } },
        ],
      });

      // No bypass IDs — tool will be re-gated and approval request created
      const result = await executeRunFromCheckpoint(
        deps, SESSION_ID, checkpoint, PREDECESSOR_RUN_ID,
        'recovery',
        new Set(), // empty bypass set
      );

      expect(result.paused).toBe(true);

      const allRequests = await approvalRequestRepo.getAll();
      expect(allRequests).toHaveLength(1);
      expect(allRequests[0].gatedAction).toEqual({
        toolCallId: 'call_risky_1',
        toolName: 'risky_tool',
        args: { target: 'production' },
      });
    });
  });
});
