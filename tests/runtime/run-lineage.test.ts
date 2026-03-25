import { describe, it, expect } from 'vitest';
import { executeRun, executeRunFromCheckpoint, validateRunLineage } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type {
  RuntimeEvent,
  UUIDv7,
  IsoDateString,
  LlmResponse,
  RunCheckpoint,
  AgentRun,
} from '@/types';
import {
  makeAgentStateBundle,
  makeTextResponse,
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
  bus: RuntimeEventBus;
} {
  const idGen = makeSequentialIdGen();
  const tsGen = makeTimestampGen();
  const runRepo = new StubAgentRunRepository();
  const events: RuntimeEvent[] = [];
  const bus = createRuntimeEventBus({
    idGen,
    tsGen,
    eventLogRepo: {
      get: async () => undefined, getAll: async () => [], put: async (e: { id: string }) => e.id,
      bulkPut: async (es: Array<{ id: string }>) => es.map((e) => e.id),
      delete: async () => {}, count: async () => 0, clear: async () => {},
      getByRunId: async () => [], getByType: async () => [], getByTimeRange: async () => [],
    },
  });
  bus.subscribeAll((e) => events.push(e));

  const deps: AgentRuntimeEngineDeps = {
    runRepo,
    runStepRepo: new StubAgentRunStepRepository(),
    messageRepo: new StubConversationMessageRepository(),
    checkpointRepo: new StubCheckpointSummaryRepository(),
    memoryRepo: new StubMemoryEntryRepository(),
    llmProvider: new StubLlmProvider(responses),
    embeddingProvider: new StubEmbeddingProvider(),
    eventBus: bus,
    toolRegistry: createStubToolRegistry(),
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

  return { deps, events, runRepo, bus };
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
    completedToolCallIds: ['call_prev_1'],
    accumulatedRunMessages: [
      { role: 'user', content: 'Help me analyze data' },
    ],
    systemPrompt: 'You are a helpful AI assistant.',
    activeObjective: 'Analyze the data',
    createdAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    ...overrides,
  };
}

describe('Run lineage', () => {
  it('executeRun creates run with null predecessorRunId and retriedFromRunId', async () => {
    const { deps, runRepo } = makeDeps([makeTextResponse('Hello')]);

    const result = await executeRun(
      deps, SESSION_ID, 'user_message', 'Say hello', [], [], [],
    );

    expect(result.run.predecessorRunId).toBeNull();
    expect(result.run.retriedFromRunId).toBeNull();
    expect(result.run.trigger).toBe('user_message');

    const runs = await runRepo.getAll();
    expect(runs[0].predecessorRunId).toBeNull();
    expect(runs[0].retriedFromRunId).toBeNull();
  });

  it('executeRunFromCheckpoint sets predecessorRunId on AgentRun record', async () => {
    const { deps, runRepo } = makeDeps([makeTextResponse('Recovered')]);

    const result = await executeRunFromCheckpoint(
      deps, SESSION_ID, makeCheckpoint(), PREDECESSOR_RUN_ID,
    );

    expect(result.run.predecessorRunId).toBe(PREDECESSOR_RUN_ID);
    expect(result.run.retriedFromRunId).toBeNull();
    expect(result.run.trigger).toBe('recovery');

    const runs = await runRepo.getAll();
    expect(runs[0].predecessorRunId).toBe(PREDECESSOR_RUN_ID);
  });

  it('executeRun with retriedFromRunId sets trigger to retry and stores lineage', async () => {
    const failedRunId = '01942e8f-8e3a-7000-8000-000000005555' as UUIDv7;
    const { deps, events, runRepo } = makeDeps([makeTextResponse('Retried')]);

    const result = await executeRun(
      deps, SESSION_ID, 'user_message', 'Retry this', [], [], [], failedRunId,
    );

    expect(result.run.trigger).toBe('retry');
    expect(result.run.retriedFromRunId).toBe(failedRunId);
    expect(result.run.predecessorRunId).toBeNull();

    // Check event
    const createdEvent = events.find((e) => e.type === 'run.created');
    expect(createdEvent).toBeDefined();
    const payload = createdEvent!.payload as { trigger: string; retriedFromRunId?: string };
    expect(payload.trigger).toBe('retry');
    expect(payload.retriedFromRunId).toBe(failedRunId);

    // Check persisted run
    const runs = await runRepo.getAll();
    expect(runs[0].retriedFromRunId).toBe(failedRunId);
    expect(runs[0].trigger).toBe('retry');
  });

  it('executeRun without retriedFromRunId does not emit retriedFromRunId in event', async () => {
    const { deps, events } = makeDeps([makeTextResponse('Normal')]);

    await executeRun(deps, SESSION_ID, 'user_message', 'Normal run', [], [], []);

    const createdEvent = events.find((e) => e.type === 'run.created');
    const payload = createdEvent!.payload as { retriedFromRunId?: string };
    expect(payload.retriedFromRunId).toBeUndefined();
  });
});

describe('validateRunLineage', () => {
  const baseRun = {
    id: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    sessionId: SESSION_ID,
    trigger: 'user_message' as const,
    status: 'running' as const,
    startedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    completedAt: null,
    toolCallsExecuted: 0,
    error: null,
  };

  it('accepts run with neither predecessorRunId nor retriedFromRunId', () => {
    expect(() => validateRunLineage({
      ...baseRun,
      predecessorRunId: null,
      retriedFromRunId: null,
    })).not.toThrow();
  });

  it('accepts resume run with only predecessorRunId', () => {
    expect(() => validateRunLineage({
      ...baseRun,
      trigger: 'recovery',
      predecessorRunId: PREDECESSOR_RUN_ID,
      retriedFromRunId: null,
    })).not.toThrow();
  });

  it('accepts retry run with only retriedFromRunId', () => {
    expect(() => validateRunLineage({
      ...baseRun,
      trigger: 'retry',
      predecessorRunId: null,
      retriedFromRunId: '01942e8f-8e3a-7000-8000-000000005555' as UUIDv7,
    })).not.toThrow();
  });

  it('rejects run with both predecessorRunId and retriedFromRunId', () => {
    expect(() => validateRunLineage({
      ...baseRun,
      predecessorRunId: PREDECESSOR_RUN_ID,
      retriedFromRunId: '01942e8f-8e3a-7000-8000-000000005555' as UUIDv7,
    })).toThrow(/mutually exclusive/);
  });
});
