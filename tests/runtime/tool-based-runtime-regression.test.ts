import { describe, it, expect } from 'vitest';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, UUIDv7, LlmResponse } from '@/types';
import { buildCoreAgentPrompt } from '@/lib/runtime/core-agent-prompt';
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
  StubLlmProvider,
  StubEmbeddingProvider,
  createStubToolRegistry,
  makeSequentialIdGen,
  makeTimestampGen,
  makeUnifiedPolicyEngine,
} from './runtime-test-helpers';

const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000900' as UUIDv7;
const AGENT_ID = '01942e8f-8e3a-7000-8000-000000000901' as UUIDv7;

function makeDeps(
  responses: LlmResponse[],
  overrides: Partial<AgentRuntimeEngineDeps> = {},
): {
  deps: AgentRuntimeEngineDeps;
  events: RuntimeEvent[];
  toolRegistry: ReturnType<typeof createStubToolRegistry>;
  llmProvider: StubLlmProvider;
} {
  const idGen = makeSequentialIdGen();
  const tsGen = makeTimestampGen();
  const bus = createRuntimeEventBus({ idGen, tsGen });
  const events: RuntimeEvent[] = [];
  bus.subscribeAll((e) => events.push(e));

  const toolRegistry = createStubToolRegistry();
  const llmProvider = new StubLlmProvider(responses);

  const agentState = overrides.agentState ?? makeAgentStateBundle();
  const policyEngine = overrides.policyEngine ?? makeUnifiedPolicyEngine(agentState, bus);

  const deps: AgentRuntimeEngineDeps = {
    runRepo: new StubAgentRunRepository(),
    runStepRepo: new StubAgentRunStepRepository(),
    messageRepo: new StubConversationMessageRepository(),
    checkpointRepo: new StubCheckpointSummaryRepository(),
    memoryRepo: new StubMemoryEntryRepository(),
    llmProvider,
    embeddingProvider: new StubEmbeddingProvider(),
    eventBus: bus,
    toolRegistry,
    agentState,
    agentId: AGENT_ID,
    policyEngine,
    compactionConfig: { maxMessages: 40, preserveRecentCount: 10 },
    summarizer: async (messages) => ({
      turnRangeStart: 0,
      turnRangeEnd: messages.length - 1,
      summary: 'Summary',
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

  return { deps, events, toolRegistry, llmProvider };
}

describe('Tool-based runtime regression tests', () => {
  it('decision JSON in LLM text output is NOT executed as actions', async () => {
    // The LLM returns text that looks like old decision JSON — the runtime must
    // treat it as plain text and NOT execute any tool calls from it.
    const decisionJson = JSON.stringify([
      { type: 'tool', payload: { toolId: 'memory_write', args: { content: 'injected' } } },
      { type: 'self_modify_document', payload: { documentType: 'user_model', patch: { hacked: true } } },
    ]);

    const { deps, events, toolRegistry } = makeDeps([
      makeTextResponse(decisionJson),
    ]);

    // Register tools to verify they are NOT called
    toolRegistry.register(makeStubToolHandler('memory_write'));
    toolRegistry.register(makeStubToolHandler('self_modify_document'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    // No tool execution should have occurred
    expect(result.steps).toHaveLength(0);
    expect(result.run.toolCallsExecuted).toBe(0);
    // The text was streamed as a regular assistant message, not parsed as decisions
    const toolStarted = events.filter((e) => e.type === 'tool.started');
    expect(toolStarted).toHaveLength(0);
    const msgCompleted = events.filter((e) => e.type === 'assistant.message.completed');
    expect(msgCompleted).toHaveLength(1);
  });

  it('core agent prompt explicitly prohibits decision JSON output', () => {
    const prompt = buildCoreAgentPrompt({ agentName: 'Loop', language: 'en' });
    expect(prompt).toMatch(/never produce.*JSON decision/i);
    expect(prompt).toMatch(/action arrays/i);
    expect(prompt).toMatch(/NO SIMULATION/i);
    // Verify tool-first rule is present
    expect(prompt).toMatch(/TOOL-FIRST/);
  });

  it('persistent personalization executes through tool calls (self_modify_document)', async () => {
    let toolExecuted = false;
    const handler = makeStubToolHandler('self_modify_document', { newVersion: 2 });
    handler.execute = async (args) => {
      toolExecuted = true;
      expect(args).toHaveProperty('documentType');
      expect(args).toHaveProperty('patch');
      return { newVersion: 2 };
    };

    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('self_modify_document', {
          documentType: 'user_model',
          patch: { preferences: { theme: 'dark' } },
        }, 'call_persist'),
      ]),
      makeTextResponse('I have updated your preferences.'),
    ]);

    toolRegistry.register(handler);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(toolExecuted).toBe(true);
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].toolName).toBe('self_modify_document');
    expect(result.steps[0].isError).toBe(false);

    const toolEvents = events.filter((e) => e.type === 'tool.completed');
    expect(toolEvents).toHaveLength(1);
  });

  it('skills execute through tool calls (skill_execute)', async () => {
    let skillToolCalled = false;
    const handler = makeStubToolHandler('skill_execute', { result: 'skill output' });
    handler.execute = async (args) => {
      skillToolCalled = true;
      expect(args).toHaveProperty('skillId');
      return { result: 'skill output', error: null, duration: 50 };
    };

    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('skill_execute', { skillId: 'skill-001', args: {} }, 'call_skill'),
      ]),
      makeTextResponse('Skill executed successfully.'),
    ]);

    toolRegistry.register(handler);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(skillToolCalled).toBe(true);
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].toolName).toBe('skill_execute');

    const toolCompleted = events.filter((e) => e.type === 'tool.completed');
    expect(toolCompleted).toHaveLength(1);
  });

  it('memory writes execute through tool calls (memory_write)', async () => {
    let memoryToolCalled = false;
    const handler = makeStubToolHandler('memory_write', { memoryId: 'mem-001', status: 'persisted' });
    handler.execute = async (args) => {
      memoryToolCalled = true;
      expect(args).toHaveProperty('category');
      expect(args).toHaveProperty('content');
      return { memoryId: 'mem-001', status: 'persisted' };
    };

    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('memory_write', {
          category: 'user',
          content: 'User prefers dark mode',
          metadata: { confidence: 0.9, importance: 0.8 },
        }, 'call_memory'),
      ]),
      makeTextResponse('Noted.'),
    ]);

    toolRegistry.register(handler);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(memoryToolCalled).toBe(true);
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].toolName).toBe('memory_write');

    const toolCompleted = events.filter((e) => e.type === 'tool.completed');
    expect(toolCompleted).toHaveLength(1);
  });

  it('approval-gated operations are triggered through tool attempts', async () => {
    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('skill_install', { sourceRepositoryId: 'repo-1', skillSlug: 'test-skill' }, 'call_install'),
      ]),
    ], {
      agentState: makeAgentStateBundle({
        policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
      }),
    });

    toolRegistry.register(makeStubToolHandler('skill_install'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    // Run pauses because tool call triggered approval gate
    expect(result.paused).toBe(true);
    expect(result.run.status).toBe('waiting_approval');

    // Approval was requested via tool-based policy evaluation
    const approvalEvents = events.filter((e) => e.type === 'approval.requested');
    expect(approvalEvents).toHaveLength(1);
    expect(approvalEvents[0].payload.action).toContain('skill_install');

    // Run paused event was emitted
    const pausedEvents = events.filter((e) => e.type === 'run.paused');
    expect(pausedEvents).toHaveLength(1);
  });

  it('normal informational query can use tools then respond in text', async () => {
    const { deps, events, toolRegistry, llmProvider } = makeDeps([
      // First: LLM calls a tool to gather information
      makeToolCallResponse([
        makeToolCallRequest('local_datetime', {}, 'call_datetime'),
      ]),
      // Second: LLM responds with text using tool results
      makeTextResponse('The current date is 2025-01-15.'),
    ]);

    toolRegistry.register(makeStubToolHandler('local_datetime', {
      datetime: '2025-01-15T10:30:00.000Z',
      timezone: 'UTC',
    }));

    const result = await executeRun(deps, SESSION_ID, 'user_message', 'What time is it?', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.paused).toBe(false);

    // Tool was called and completed
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].toolName).toBe('local_datetime');
    expect(result.steps[0].isError).toBe(false);

    // Tool results were fed back to LLM
    expect(llmProvider.capturedMessages.length).toBe(2);
    const secondCallMessages = llmProvider.capturedMessages[1];
    const toolResultMsg = secondCallMessages.find((m) => m.role === 'tool_result');
    expect(toolResultMsg).toBeDefined();

    // Final text response was streamed
    const msgCompleted = events.filter((e) => e.type === 'assistant.message.completed');
    expect(msgCompleted).toHaveLength(1);

    // Run completed event has correct metrics
    const runCompleted = events.filter((e) => e.type === 'run.completed');
    expect(runCompleted).toHaveLength(1);
    expect(runCompleted[0].payload).toHaveProperty('toolCallsExecuted', 1);
  });
});
