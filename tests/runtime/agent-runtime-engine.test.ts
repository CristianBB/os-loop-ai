import { describe, it, expect } from 'vitest';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type {
  RuntimeEvent,
  UUIDv7,
  IsoDateString,
  MemoryCategory,
  LlmResponse,
} from '@/types';
import {
  makeAgentStateBundle,
  makePolicySet,
  makeUserMessage,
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
  makeUnifiedPolicyEngine,
} from './runtime-test-helpers';

const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;
const AGENT_ID = '01942e8f-8e3a-7000-8000-000000000200' as UUIDv7;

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
  const bus = createRuntimeEventBus({ idGen, tsGen });
  const events: RuntimeEvent[] = [];
  bus.subscribeAll((e) => events.push(e));

  const runRepo = new StubAgentRunRepository();
  const runStepRepo = new StubAgentRunStepRepository();
  const messageRepo = new StubConversationMessageRepository();
  const checkpointRepo = new StubCheckpointSummaryRepository();
  const memoryRepo = new StubMemoryEntryRepository();
  const llmProvider = new StubLlmProvider(responses);
  const embeddingProvider = new StubEmbeddingProvider();
  const toolRegistry = createStubToolRegistry();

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
    summarizer: async (messages) => ({
      turnRangeStart: 0,
      turnRangeEnd: messages.length - 1,
      summary: 'Compacted summary',
      goals: [],
      unresolvedItems: [],
      learnedPreferences: [],
      referencedTools: [],
      referencedSkills: [],
      extractedMemoryCandidates: [],
    }),
    idGen,
    tsGen,
    ...overrides,
  };

  return { deps, events, runRepo, runStepRepo, messageRepo, llmProvider, bus, toolRegistry };
}

describe('AgentRuntimeEngine', () => {
  it('simple text response completes run', async () => {
    const { deps, events, runRepo } = makeDeps([makeTextResponse('Hello!')]);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.paused).toBe(false);

    // Check events
    const msgStarted = events.filter((e) => e.type === 'assistant.message.started');
    const msgCompleted = events.filter((e) => e.type === 'assistant.message.completed');
    expect(msgStarted).toHaveLength(1);
    expect(msgCompleted).toHaveLength(1);

    // Check persistence
    const runs = await runRepo.getAll();
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('completed');
  });

  it('tool call → execute → result fed back → text → done', async () => {
    const { deps, events, llmProvider, toolRegistry } = makeDeps([
      // First response: tool call
      makeToolCallResponse([makeToolCallRequest('web_search', { q: 'test' }, 'call_1')]),
      // Second response after tool result: text
      makeTextResponse('Here are the results.'),
    ]);

    // Register the tool so it can be executed
    toolRegistry.register(makeStubToolHandler('web_search', { results: ['r1'] }));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    // LLM was called twice (tool call, then text)
    expect(llmProvider.capturedMessages.length).toBe(2);
    // Should have 1 tool call step
    expect(result.steps).toHaveLength(1);

    // Check tool events
    const toolStarted = events.filter((e) => e.type === 'tool.started');
    const toolCompleted = events.filter((e) => e.type === 'tool.completed');
    expect(toolStarted).toHaveLength(1);
    expect(toolCompleted).toHaveLength(1);
  });

  it('multiple tool calls in one turn', async () => {
    const { deps, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('web_search', { q: 'a' }, 'call_1'),
        makeToolCallRequest('calculator', { expr: '2+2' }, 'call_2'),
      ]),
      makeTextResponse('Done with both tools.'),
    ]);

    toolRegistry.register(makeStubToolHandler('web_search', { results: [] }));
    toolRegistry.register(makeStubToolHandler('calculator', 4));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.steps).toHaveLength(2);
  });

  it('approval flow: tool requires approval → run pauses', async () => {
    const { deps, events } = makeDeps([
      makeToolCallResponse([makeToolCallRequest('skill_install', { slug: 'test' }, 'call_1')]),
    ], {
      agentState: makeAgentStateBundle({
        policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
      }),
    });

    // Register the tool
    const toolRegistry = deps.toolRegistry as ReturnType<typeof createStubToolRegistry>;
    toolRegistry.register(makeStubToolHandler('skill_install'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.paused).toBe(true);
    expect(result.run.status).toBe('waiting_approval');
    const approvalEvents = events.filter((e) => e.type === 'approval.requested');
    expect(approvalEvents).toHaveLength(1);
  });

  it('max iterations exceeded → run fails', async () => {
    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([makeToolCallRequest('web_search', { q: '1' }, 'call_1')]),
      makeToolCallResponse([makeToolCallRequest('web_search', { q: '2' }, 'call_2')]),
      makeToolCallResponse([makeToolCallRequest('web_search', { q: '3' }, 'call_3')]),
    ], { maxLoopIterations: 2 });

    toolRegistry.register(makeStubToolHandler('web_search'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('failed');
    expect(result.run.error).toBe('Max loop iterations exceeded');
    const failedEvents = events.filter((e) => e.type === 'run.failed');
    expect(failedEvents).toHaveLength(1);
  });

  it('streaming text deltas emitted correctly', async () => {
    const { deps, events } = makeDeps([makeTextResponse('Hello world!')]);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');

    const deltas = events.filter((e) => e.type === 'assistant.message.delta');
    // StubLlmProvider streams in 8-char chunks
    expect(deltas.length).toBeGreaterThan(0);
    const combinedContent = deltas.map((d) =>
      d.type === 'assistant.message.delta' ? d.payload.content : '',
    ).join('');
    expect(combinedContent).toBe('Hello world!');

    const started = events.filter((e) => e.type === 'assistant.message.started');
    const completed = events.filter((e) => e.type === 'assistant.message.completed');
    expect(started).toHaveLength(1);
    expect(completed).toHaveLength(1);
  });

  it('tool events (started, completed, failed) emitted correctly', async () => {
    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([makeToolCallRequest('failing_tool', {}, 'call_1')]),
      makeTextResponse('Tool failed.'),
    ]);

    // Register a tool that throws
    const handler = makeStubToolHandler('failing_tool');
    handler.execute = async () => { throw new Error('Tool exploded'); };
    toolRegistry.register(handler);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    const toolStarted = events.filter((e) => e.type === 'tool.started');
    const toolFailed = events.filter((e) => e.type === 'tool.failed');
    expect(toolStarted).toHaveLength(1);
    expect(toolFailed).toHaveLength(1);
  });

  it('run persistence (run saved to repo)', async () => {
    const { deps, runRepo, runStepRepo } = makeDeps([makeTextResponse('Hi')]);

    await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    const runs = await runRepo.getAll();
    expect(runs).toHaveLength(1);
    expect(runs[0].sessionId).toBe(SESSION_ID);
  });

  it('emits run.created event at start', async () => {
    const { deps, events } = makeDeps([makeTextResponse('')]);

    await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    const created = events.filter((e) => e.type === 'run.created');
    expect(created).toHaveLength(1);
  });

  it('marks run failed on LLM error', async () => {
    const llmProvider = new StubLlmProvider([]);
    // Override generateResponseStream to throw
    llmProvider.generateResponseStream = async function* () {
      throw new Error('LLM service unavailable');
    };
    const { deps, events } = makeDeps([], { llmProvider });

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('failed');
    expect(result.run.error).toContain('LLM service unavailable');
    const failedEvents = events.filter((e) => e.type === 'run.failed');
    expect(failedEvents).toHaveLength(1);
  });

  it('handles tool not found gracefully', async () => {
    const { deps } = makeDeps([
      // Call a tool that's not registered
      makeToolCallResponse([makeToolCallRequest('nonexistent_tool', {}, 'call_1')]),
      makeTextResponse('Tool not found, sorry.'),
    ]);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    // Step recorded with error
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].isError).toBe(true);
    expect(result.steps[0].result).toContain('not found');
  });

  describe('approval pausing', () => {
    it('sets run status to paused when approval is required', async () => {
      const { deps, toolRegistry } = makeDeps([
        makeToolCallResponse([makeToolCallRequest('skill_install', { slug: 'test' }, 'call_1')]),
      ], {
        agentState: makeAgentStateBundle({
          policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
        }),
      });

      (deps.toolRegistry as ReturnType<typeof createStubToolRegistry>).register(
        makeStubToolHandler('skill_install'),
      );

      const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

      expect(result.paused).toBe(true);
      expect(result.run.status).toBe('waiting_approval');
    });

    it('emits run.paused event when pausing', async () => {
      const { deps, events, toolRegistry } = makeDeps([
        makeToolCallResponse([makeToolCallRequest('skill_install', { slug: 'test' }, 'call_1')]),
      ], {
        agentState: makeAgentStateBundle({
          policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
        }),
      });

      toolRegistry.register(makeStubToolHandler('skill_install'));

      const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

      expect(result.paused).toBe(true);
      const pausedEvents = events.filter((e) => e.type === 'run.paused');
      expect(pausedEvents).toHaveLength(1);
      expect(pausedEvents[0].payload).toEqual({
        runId: result.run.id,
        reason: expect.stringContaining('skill_install'),
      });
    });
  });

  it('text-only response without tool calls completes the run', async () => {
    const { deps, events } = makeDeps([makeTextResponse('Hello from LLM')]);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.paused).toBe(false);
    const failedEvents = events.filter((e) => e.type === 'run.failed');
    expect(failedEvents).toHaveLength(0);
    const completedEvents = events.filter((e) => e.type === 'run.completed');
    expect(completedEvents).toHaveLength(1);
  });

  it('agentic loop feeds tool results back to LLM', async () => {
    const { deps, llmProvider, toolRegistry } = makeDeps([
      makeToolCallResponse([makeToolCallRequest('web_search', { q: 'test' }, 'call_1')]),
      makeTextResponse('Done.'),
    ]);

    toolRegistry.register(makeStubToolHandler('web_search', { ok: true }));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    // LLM was called twice
    expect(llmProvider.capturedMessages.length).toBe(2);
    // Second call should include tool results in messages
    const secondCallMessages = llmProvider.capturedMessages[1];
    const toolResultMsg = secondCallMessages.find((m) => m.role === 'tool_result');
    expect(toolResultMsg).toBeDefined();
  });

  it('default max iterations allows at least 30 loop cycles', async () => {
    const responses: LlmResponse[] = [];
    for (let i = 0; i < 30; i++) {
      responses.push(makeToolCallResponse([makeToolCallRequest('web_search', { q: `query_${i}` }, `call_${i}`)]));
    }
    responses.push(makeTextResponse('Finally done.'));

    const { deps, toolRegistry } = makeDeps(responses);
    toolRegistry.register(makeStubToolHandler('web_search'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.steps).toHaveLength(30);
  });

  it('builds planner context from raw messages, checkpoints, and memories', async () => {
    const { deps, llmProvider } = makeDeps([makeTextResponse('Got it.')]);
    const messages = [makeUserMessage('Hello')];
    const memories = [{ content: 'User likes TS', category: 'user' as MemoryCategory, score: 0.9 }];

    await executeRun(deps, SESSION_ID, 'user_message', 'Help user', messages, [], memories);

    // LLM was called once
    expect(llmProvider.capturedMessages).toHaveLength(1);
    // System prompt should contain something about the agent
    expect(llmProvider.capturedSystemPrompt).toBeTruthy();
  });

  it('policy engine blocks tool calls on blocked documents', async () => {
    const { deps, toolRegistry } = makeDeps([
      makeToolCallResponse([makeToolCallRequest('self_modify_document', { documentType: 'boot_definition', patch: {} }, 'call_1')]),
      makeTextResponse('Blocked.'),
    ]);

    toolRegistry.register(makeStubToolHandler('self_modify_document'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    // The step should be recorded with error (policy denied)
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].isError).toBe(true);
    expect(result.steps[0].result).toContain('Policy denied');
  });
});
