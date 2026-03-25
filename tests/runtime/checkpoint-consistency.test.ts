import { describe, it, expect } from 'vitest';
import {
  validateCheckpointConsistency,
  isCheckpointValidForResume,
} from '@/lib/conversations/recovery-service';
import { executeRunFromCheckpoint } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RunCheckpoint, UUIDv7, IsoDateString, LlmResponse } from '@/types';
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
    ],
    systemPrompt: 'You are a helpful AI assistant.',
    activeObjective: 'Analyze the data',
    createdAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    ...overrides,
  };
}

function makeDeps(responses: LlmResponse[]): { deps: AgentRuntimeEngineDeps } {
  const idGen = makeSequentialIdGen();
  const tsGen = makeTimestampGen();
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

  return {
    deps: {
      runRepo: new StubAgentRunRepository(),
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
    },
  };
}

describe('validateCheckpointConsistency', () => {
  it('accepts a clean pre_llm_call checkpoint', () => {
    const cp = makeCheckpoint({ phase: 'pre_llm_call', pendingToolCalls: [], completedToolResults: [] });
    expect(validateCheckpointConsistency(cp)).toEqual({ valid: true });
  });

  it('rejects pre_llm_call with non-empty pendingToolCalls', () => {
    const cp = makeCheckpoint({
      phase: 'pre_llm_call',
      pendingToolCalls: [{ id: 'call_1', name: 'search', args: {} }],
      completedToolResults: [],
    });
    const result = validateCheckpointConsistency(cp);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('pre_llm_call');
    expect(result.reason).toContain('pendingToolCalls');
  });

  it('rejects pre_llm_call with non-empty completedToolResults', () => {
    const cp = makeCheckpoint({
      phase: 'pre_llm_call',
      pendingToolCalls: [],
      completedToolResults: [{ callId: 'call_1', content: 'done', isError: false }],
    });
    const result = validateCheckpointConsistency(cp);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('completedToolResults');
  });

  it('accepts valid post_tool_result with all callIds matching', () => {
    const cp = makeCheckpoint({
      phase: 'post_tool_result',
      pendingToolCalls: [
        { id: 'call_1', name: 'search', args: {} },
        { id: 'call_2', name: 'analyze', args: {} },
      ],
      completedToolResults: [
        { callId: 'call_1', content: 'found', isError: false },
      ],
    });
    expect(validateCheckpointConsistency(cp)).toEqual({ valid: true });
  });

  it('rejects post_tool_result with callId not in pendingToolCalls', () => {
    const cp = makeCheckpoint({
      phase: 'post_tool_result',
      pendingToolCalls: [{ id: 'call_1', name: 'search', args: {} }],
      completedToolResults: [
        { callId: 'call_1', content: 'found', isError: false },
        { callId: 'call_ORPHAN', content: 'ghost', isError: false },
      ],
    });
    const result = validateCheckpointConsistency(cp);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('call_ORPHAN');
  });

  it('rejects post_tool_result when completed count exceeds pending count', () => {
    const cp = makeCheckpoint({
      phase: 'post_tool_result',
      pendingToolCalls: [{ id: 'call_1', name: 'search', args: {} }],
      completedToolResults: [
        { callId: 'call_1', content: 'a', isError: false },
        { callId: 'call_1', content: 'b', isError: false },
      ],
    });
    const result = validateCheckpointConsistency(cp);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('exceeds');
  });

  it('passes through non-safe phases without extra checks', () => {
    const cp = makeCheckpoint({
      phase: 'post_tool_calls_received',
      pendingToolCalls: [{ id: 'call_1', name: 'search', args: {} }],
      completedToolResults: [],
    });
    expect(validateCheckpointConsistency(cp)).toEqual({ valid: true });
  });
});

describe('isCheckpointValidForResume with consistency checks', () => {
  it('returns false for inconsistent post_tool_result checkpoint', () => {
    const cp = makeCheckpoint({
      phase: 'post_tool_result',
      pendingToolCalls: [],
      completedToolResults: [{ callId: 'call_ORPHAN', content: 'ghost', isError: false }],
    });
    expect(isCheckpointValidForResume(cp)).toBe(false);
  });

  it('returns true for consistent post_tool_result checkpoint', () => {
    const cp = makeCheckpoint({
      phase: 'post_tool_result',
      pendingToolCalls: [{ id: 'call_1', name: 'search', args: {} }],
      completedToolResults: [{ callId: 'call_1', content: 'done', isError: false }],
    });
    expect(isCheckpointValidForResume(cp)).toBe(true);
  });
});

describe('executeRunFromCheckpoint consistency guard', () => {
  it('throws on inconsistent checkpoint', async () => {
    const { deps } = makeDeps([makeTextResponse('Should not reach')]);

    const badCheckpoint = makeCheckpoint({
      phase: 'pre_llm_call',
      pendingToolCalls: [{ id: 'call_1', name: 'search', args: {} }],
      completedToolResults: [],
    });

    await expect(
      executeRunFromCheckpoint(deps, SESSION_ID, badCheckpoint, PREDECESSOR_RUN_ID),
    ).rejects.toThrow('Checkpoint consistency violation');
  });
});
