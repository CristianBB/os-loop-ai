import { describe, it, expect } from 'vitest';
import { executeRunFromCheckpoint } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type {
  RuntimeEvent,
  UUIDv7,
  IsoDateString,
  LlmResponse,
  RunCheckpoint,
} from '@/types';
import {
  makeAgentStateBundle,
  makeTextResponse,
  makeToolCallResponse,
  makeToolCallRequest,
  makeStubToolHandler,
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
  StubMemoryEntryRepository,
  StubLlmProvider,
  StubEmbeddingProvider,
  createStubToolRegistry,
  makeSequentialIdGen,
  makeTimestampGen,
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
    agentState: makeAgentStateBundle(),
    agentId: AGENT_ID,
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
});
