import { describe, it, expect } from 'vitest';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, UUIDv7, LlmResponse } from '@/types';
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
} from '../runtime/runtime-test-helpers';

const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000900' as UUIDv7;
const AGENT_ID = '01942e8f-8e3a-7000-8000-000000000901' as UUIDv7;

function makeDeps(
  responses: LlmResponse[],
  overrides: Partial<AgentRuntimeEngineDeps> = {},
): {
  deps: AgentRuntimeEngineDeps;
  events: RuntimeEvent[];
  toolRegistry: ReturnType<typeof createStubToolRegistry>;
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

  return { deps, events, toolRegistry };
}

describe('Approval-Gated Resume Integration', () => {
  it('tool requiring approval pauses run and emits approval.requested', async () => {
    const agentState = makeAgentStateBundle({
      policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
    });

    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('skill_install', { sourceRepositoryId: 'repo-1', skillSlug: 'test-skill' }, 'call_install'),
      ]),
    ], { agentState });

    toolRegistry.register(makeStubToolHandler('skill_install'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.paused).toBe(true);
    expect(result.run.status).toBe('waiting_approval');

    const approvalEvents = events.filter((e) => e.type === 'approval.requested');
    expect(approvalEvents).toHaveLength(1);
    expect(approvalEvents[0].payload.action).toContain('skill_install');

    const pausedEvents = events.filter((e) => e.type === 'run.paused');
    expect(pausedEvents).toHaveLength(1);
  });

  it('non-gated tool executes normally without pausing', async () => {
    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('local_datetime', {}, 'call_datetime'),
      ]),
      makeTextResponse('The date is 2025-01-15.'),
    ]);

    toolRegistry.register(makeStubToolHandler('local_datetime', {
      datetime: '2025-01-15T10:30:00.000Z',
      timezone: 'UTC',
    }));

    const result = await executeRun(deps, SESSION_ID, 'user_message', 'What time is it?', [], [], []);

    expect(result.paused).toBe(false);
    expect(result.run.status).toBe('completed');
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].toolName).toBe('local_datetime');

    const approvalEvents = events.filter((e) => e.type === 'approval.requested');
    expect(approvalEvents).toHaveLength(0);
  });

  it('blocked document modification is denied outright', async () => {
    const { deps, events, toolRegistry } = makeDeps([
      makeToolCallResponse([
        makeToolCallRequest('self_modify_document', {
          documentType: 'boot_definition',
          patch: { hacked: true },
        }, 'call_modify'),
      ]),
      makeTextResponse('I cannot modify that document.'),
    ]);

    toolRegistry.register(makeStubToolHandler('self_modify_document'));

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    // Run should complete (not pause) because the tool was denied, not gated
    expect(result.run.status).toBe('completed');
    // The tool should have failed
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].isError).toBe(true);
  });
});
