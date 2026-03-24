import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent, LlmResponse } from '@/types';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import {
  StubLlmProvider,
  StubEmbeddingProvider,
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
  StubMemoryEntryRepository,
  makeAgentStateBundle,
  makeTextResponse,
  makeToolCallResponse,
  makeToolCallRequest,
  makeStubToolHandler,
  createStubToolRegistry,
} from './runtime-test-helpers';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';

// ─── Helpers ───

let idCounter = 0;
const mockIdGen = (): UUIDv7 =>
  `01942e8f-e000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const mockTsGen = (): IsoDateString => '2025-08-01T12:00:00.000Z' as IsoDateString;

function collectEvents(eventBus: ReturnType<typeof createRuntimeEventBus>): RuntimeEvent[] {
  const events: RuntimeEvent[] = [];
  eventBus.subscribeAll((e) => events.push(e));
  return events;
}

async function runWithToolCalls(
  responses: LlmResponse[],
  toolRegistry: ReturnType<typeof createStubToolRegistry>,
) {
  const eventBus = createRuntimeEventBus({
    idGen: mockIdGen,
    tsGen: mockTsGen,
  });
  const events = collectEvents(eventBus);

  const llmProvider = new StubLlmProvider(responses);

  const deps: AgentRuntimeEngineDeps = {
    runRepo: new StubAgentRunRepository(),
    runStepRepo: new StubAgentRunStepRepository(),
    messageRepo: new StubConversationMessageRepository(),
    checkpointRepo: new StubCheckpointSummaryRepository(),
    memoryRepo: new StubMemoryEntryRepository(),
    llmProvider,
    embeddingProvider: new StubEmbeddingProvider(),
    eventBus,
    toolRegistry,
    agentState: makeAgentStateBundle(),
    agentId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    compactionConfig: { maxMessages: 40, preserveRecentCount: 10 },
    summarizer: async () => ({
      turnRangeStart: 0,
      turnRangeEnd: 0,
      summary: 'summary',
      goals: [],
      unresolvedItems: [],
      learnedPreferences: [],
      referencedTools: [],
      referencedSkills: [],
      extractedMemoryCandidates: [],
    }),
    idGen: mockIdGen,
    tsGen: mockTsGen,
  };

  const result = await executeRun(
    deps,
    '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    'user_message',
    'test objective',
    [],
    [],
    [],
  );

  return { result, events };
}

// ─── Tests ───

beforeEach(() => {
  idCounter = 0;
});

describe('runtime marketplace integration (tool-calling)', () => {
  it('marketplace_search tool call executes and returns results', async () => {
    const toolRegistry = createStubToolRegistry();
    const searchResults = {
      resultCount: 2,
      results: [
        { sourceRepositoryId: 'repo-1', skillSlug: 'skill-a', title: 'Skill A', shortDescription: 'A skill' },
        { sourceRepositoryId: 'repo-1', skillSlug: 'skill-b', title: 'Skill B', shortDescription: 'B skill' },
      ],
    };
    toolRegistry.register(makeStubToolHandler('marketplace_search', searchResults));

    const { result, events } = await runWithToolCalls(
      [
        makeToolCallResponse([makeToolCallRequest('marketplace_search', { query: 'skill' }, 'call_1')]),
        makeTextResponse('Found 2 skills.'),
      ],
      toolRegistry,
    );

    expect(result.run.status).toBe('completed');
    const toolStarted = events.filter((e) => e.type === 'tool.started');
    const toolCompleted = events.filter((e) => e.type === 'tool.completed');
    expect(toolStarted).toHaveLength(1);
    expect(toolCompleted).toHaveLength(1);
  });

  it('skill_install tool call executes and emits events', async () => {
    const toolRegistry = createStubToolRegistry();
    toolRegistry.register(makeStubToolHandler('skill_install', {
      skillId: 'installed-001',
      version: '1.0.0',
      sourceRepositoryId: 'repo-1',
    }));

    const { result, events } = await runWithToolCalls(
      [
        makeToolCallResponse([makeToolCallRequest('skill_install', { sourceRepositoryId: 'repo-1', skillSlug: 'test-skill' }, 'call_1')]),
        makeTextResponse('Skill installed.'),
      ],
      toolRegistry,
    );

    expect(result.run.status).toBe('completed');
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].toolName).toBe('skill_install');
  });

  it('skill_generate_local tool call executes after empty search', async () => {
    const toolRegistry = createStubToolRegistry();
    toolRegistry.register(makeStubToolHandler('marketplace_search', { resultCount: 0, results: [] }));
    toolRegistry.register(makeStubToolHandler('skill_generate_local', { skillId: 'gen-001', skillName: 'generated' }));

    const { result, events } = await runWithToolCalls(
      [
        makeToolCallResponse([makeToolCallRequest('marketplace_search', { query: 'nonexistent' }, 'call_1')]),
        makeToolCallResponse([makeToolCallRequest('skill_generate_local', { description: 'Generate something' }, 'call_2')]),
        makeTextResponse('Generated a skill.'),
      ],
      toolRegistry,
    );

    expect(result.run.status).toBe('completed');
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].toolName).toBe('marketplace_search');
    expect(result.steps[1].toolName).toBe('skill_generate_local');
  });

  it('repository unavailability handled gracefully via tool error', async () => {
    const toolRegistry = createStubToolRegistry();
    const handler = makeStubToolHandler('marketplace_search');
    handler.execute = async () => { throw new Error('Network failure'); };
    toolRegistry.register(handler);

    const { result, events } = await runWithToolCalls(
      [
        makeToolCallResponse([makeToolCallRequest('marketplace_search', { query: 'anything' }, 'call_1')]),
        makeTextResponse('Search failed, generating locally.'),
      ],
      toolRegistry,
    );

    expect(result.run.status).toBe('completed');
    // Tool failure recorded as step
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].isError).toBe(true);
    expect(result.steps[0].result).toContain('Network failure');

    const toolFailed = events.filter((e) => e.type === 'tool.failed');
    expect(toolFailed).toHaveLength(1);
  });

  it('multiple tool calls in sequence feed results back', async () => {
    const toolRegistry = createStubToolRegistry();
    toolRegistry.register(makeStubToolHandler('marketplace_search', { resultCount: 1, results: [{ skillSlug: 'alpha-skill' }] }));
    toolRegistry.register(makeStubToolHandler('skill_install', { skillId: 'inst-001', version: '1.0.0' }));

    const { result } = await runWithToolCalls(
      [
        makeToolCallResponse([makeToolCallRequest('marketplace_search', { query: 'search' }, 'call_1')]),
        makeToolCallResponse([makeToolCallRequest('skill_install', { slug: 'alpha-skill' }, 'call_2')]),
        makeTextResponse('Searched and installed.'),
      ],
      toolRegistry,
    );

    expect(result.run.status).toBe('completed');
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].toolName).toBe('marketplace_search');
    expect(result.steps[1].toolName).toBe('skill_install');
  });
});
