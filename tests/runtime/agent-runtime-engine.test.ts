import { describe, it, expect, beforeEach } from 'vitest';
import { executeRun } from '@/lib/runtime/agent-runtime-engine';
import type { AgentRuntimeEngineDeps } from '@/lib/runtime/agent-runtime-engine';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type {
  RuntimeEvent,
  UUIDv7,
  IsoDateString,
  ConversationCheckpointSummary,
  MemoryCategory,
  AgentDecision,
} from '@/types';
import {
  makeAgentStateBundle,
  makeRespondDecision,
  makeToolDecision,
  makeSkillDecision,
  makeMemoryWriteDecision,
  makeConversationCompactDecision,
  makeMarketplaceSearchDecision,
  makeSkillGenerateLocalDecision,
  makeSkillInstallDecision,
  makeRequestApprovalDecision,
  makeFinalizeRunDecision,
  makeSelfModifyDocumentDecision,
  makePolicySet,
  makeUserMessage,
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubConversationMessageRepository,
  StubCheckpointSummaryRepository,
  StubMemoryEntryRepository,
  StubLlmProvider,
  StubEmbeddingProvider,
  createStubDecisionHandler,
  makeSequentialIdGen,
  makeTimestampGen,
} from './runtime-test-helpers';
import type { DecisionHandler } from './runtime-test-helpers';

const SESSION_ID = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;
const AGENT_ID = '01942e8f-8e3a-7000-8000-000000000200' as UUIDv7;

function makeDeps(
  decisionBatches: AgentDecision[][],
  overrides: Partial<AgentRuntimeEngineDeps> = {},
): {
  deps: AgentRuntimeEngineDeps;
  events: RuntimeEvent[];
  handler: DecisionHandler;
  runRepo: StubAgentRunRepository;
  runStepRepo: StubAgentRunStepRepository;
  messageRepo: StubConversationMessageRepository;
  llmProvider: StubLlmProvider;
  bus: RuntimeEventBus;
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
  const llmProvider = new StubLlmProvider(decisionBatches);
  const embeddingProvider = new StubEmbeddingProvider();
  const { handler } = createStubDecisionHandler();

  const deps: AgentRuntimeEngineDeps = {
    runRepo,
    runStepRepo,
    messageRepo,
    checkpointRepo,
    memoryRepo,
    llmProvider,
    embeddingProvider,
    eventBus: bus,
    decisionHandler: handler,
    agentState: makeAgentStateBundle(),
    agentId: AGENT_ID,
    toolSummaries: [{ id: 't1', name: 'web_search', description: 'Search' }],
    skillSummaries: [{ id: 's1', name: 'summarize', description: 'Summarize', capabilities: ['text'] }],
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

  return { deps, events, handler, runRepo, runStepRepo, messageRepo, llmProvider, bus };
}

describe('AgentRuntimeEngine', () => {
  it('builds planner context from raw messages, checkpoints, and memories', async () => {
    const batches = [[makeFinalizeRunDecision()]];
    const { deps, llmProvider } = makeDeps(batches);
    const messages = [makeUserMessage('Hello')];
    const memories = [{ content: 'User likes TS', category: 'user' as MemoryCategory, score: 0.9 }];

    await executeRun(deps, SESSION_ID, 'user_message', 'Help user', messages, [], memories);

    expect(llmProvider.capturedContexts).toHaveLength(1);
    const ctx = llmProvider.capturedContexts[0];
    expect(ctx.recentRawTurns).toHaveLength(1);
    expect(ctx.retrievedMemories).toHaveLength(1);
    expect(ctx.retrievedMemories[0].content).toBe('User likes TS');
    expect(ctx.activeObjective).toBe('Help user');
  });

  it('dispatches valid decisions', async () => {
    const batches = [[makeRespondDecision('Hi'), makeFinalizeRunDecision()]];
    const { deps } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.steps).toHaveLength(2);
  });

  it('fails safely on invalid decision type', async () => {
    const invalidDecision = { type: 'totally_invalid' } as unknown as AgentDecision;
    const batches = [[invalidDecision]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('failed');
    expect(result.run.error).toContain('Invalid decision type');
    const failedEvents = events.filter((e) => e.type === 'run.failed');
    expect(failedEvents).toHaveLength(1);
  });

  it('respond + finalize_run completes run correctly', async () => {
    const batches = [[makeRespondDecision('Hello!'), makeFinalizeRunDecision()]];
    const { deps, events, runRepo, runStepRepo } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.run.decisionsExecuted).toBe(2);
    expect(result.paused).toBe(false);

    // Check events
    const msgStarted = events.filter((e) => e.type === 'assistant.message.started');
    const msgDelta = events.filter((e) => e.type === 'assistant.message.delta');
    const msgCompleted = events.filter((e) => e.type === 'assistant.message.completed');
    expect(msgStarted).toHaveLength(1);
    expect(msgDelta.length).toBeGreaterThan(0);
    expect(msgCompleted).toHaveLength(1);

    // Check persistence
    const runs = await runRepo.getAll();
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('completed');

    const steps = await runStepRepo.getAll();
    expect(steps).toHaveLength(2);
  });

  it('tool decision dispatches correctly', async () => {
    const batches = [[makeToolDecision('web_search', { q: 'test' }), makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);
    const { handler } = createStubDecisionHandler();
    deps.decisionHandler = handler;

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    const toolStarted = events.filter((e) => e.type === 'tool.started');
    const toolCompleted = events.filter((e) => e.type === 'tool.completed');
    expect(toolStarted).toHaveLength(1);
    expect(toolCompleted).toHaveLength(1);
  });

  it('skill decision dispatches correctly', async () => {
    const batches = [[makeSkillDecision('summarize', {}), makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);
    const { handler } = createStubDecisionHandler();
    deps.decisionHandler = handler;

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    const skillStarted = events.filter((e) => e.type === 'skill.started');
    const skillCompleted = events.filter((e) => e.type === 'skill.completed');
    expect(skillStarted).toHaveLength(1);
    expect(skillCompleted).toHaveLength(1);
  });

  it('conversation_compact dispatches compaction', async () => {
    const batches = [[makeConversationCompactDecision(), makeFinalizeRunDecision()]];
    const { deps, events, messageRepo } = makeDeps(batches);

    // Add enough messages to trigger compaction
    for (let i = 0; i < 50; i++) {
      await messageRepo.put({
        ...makeUserMessage(`msg ${i}`),
        id: `01942e8f-8e3a-7000-8000-${String(i + 300).padStart(12, '0')}` as UUIDv7,
        sessionId: SESSION_ID,
      });
    }

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    const compactedEvents = events.filter((e) => e.type === 'conversation.compacted');
    expect(compactedEvents).toHaveLength(1);
  });

  it('memory_write persists memory correctly', async () => {
    const batches = [[makeMemoryWriteDecision('semantic', 'Important fact'), makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    const memoryEvents = events.filter((e) => e.type === 'memory.persisted');
    expect(memoryEvents).toHaveLength(1);
  });

  it('marketplace_search dispatches and emits events', async () => {
    const batches = [[makeMarketplaceSearchDecision('summary tool'), makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    const searchStarted = events.filter((e) => e.type === 'marketplace.search.started');
    const searchCompleted = events.filter((e) => e.type === 'marketplace.search.completed');
    expect(searchStarted).toHaveLength(1);
    expect(searchCompleted).toHaveLength(1);
  });

  it('skill_generate_local dispatches and emits events', async () => {
    const batches = [[makeSkillGenerateLocalDecision('Create summarizer'), makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    const genStarted = events.filter((e) => e.type === 'skill.generate.started');
    const genCompleted = events.filter((e) => e.type === 'skill.generate.completed');
    expect(genStarted).toHaveLength(1);
    expect(genCompleted).toHaveLength(1);
  });

  it('request_approval pauses execution', async () => {
    const batches = [[
      makeRequestApprovalDecision('delete data', 'Destructive action'),
      makeFinalizeRunDecision(), // should NOT be reached
    ]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.paused).toBe(true);
    expect(result.pauseReason).toContain('delete data');
    expect(result.run.status).toBe('paused'); // NOT completed
    const approvalEvents = events.filter((e) => e.type === 'approval.requested');
    expect(approvalEvents).toHaveLength(1);
    // finalize_run should NOT have been executed
    expect(result.steps).toHaveLength(1);
  });

  it('finalize_run closes the run correctly', async () => {
    const batches = [[makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.run.completedAt).toBeDefined();
    const completedEvents = events.filter((e) => e.type === 'run.completed');
    expect(completedEvents).toHaveLength(1);
  });

  it('runs and run steps are persisted locally', async () => {
    const batches = [[makeRespondDecision('Hi'), makeFinalizeRunDecision()]];
    const { deps, runRepo, runStepRepo } = makeDeps(batches);

    await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    const runs = await runRepo.getAll();
    expect(runs).toHaveLength(1);
    expect(runs[0].sessionId).toBe(SESSION_ID);

    const steps = await runStepRepo.getAll();
    expect(steps).toHaveLength(2);
    expect(steps[0].stepNumber).toBe(1);
    expect(steps[1].stepNumber).toBe(2);
  });

  it('emits run.created event at start', async () => {
    const batches = [[makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);

    await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    const created = events.filter((e) => e.type === 'run.created');
    expect(created).toHaveLength(1);
  });

  it('marks run failed on LLM error', async () => {
    const llmProvider = new StubLlmProvider([]);
    // Override generateDecisions to throw
    llmProvider.generateDecisions = async () => {
      throw new Error('LLM service unavailable');
    };
    const { deps, events } = makeDeps([[]], { llmProvider });

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('failed');
    expect(result.run.error).toContain('LLM service unavailable');
    const failedEvents = events.filter((e) => e.type === 'run.failed');
    expect(failedEvents).toHaveLength(1);
  });

  it('self_modify_document executes without approval', async () => {
    const batches = [[makeSelfModifyDocumentDecision(), makeFinalizeRunDecision()]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.paused).toBe(false);
    expect(result.run.status).toBe('completed');
    const approvalEvents = events.filter((e) => e.type === 'approval.requested');
    expect(approvalEvents).toHaveLength(0);
  });

  it('policy engine converts gated skill_install to request_approval', async () => {
    const batches = [[makeSkillInstallDecision(), makeFinalizeRunDecision()]];
    const agentState = makeAgentStateBundle({
      policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
    });
    const { deps, events } = makeDeps(batches, { agentState });

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.paused).toBe(true);
    const approvalEvents = events.filter((e) => e.type === 'approval.requested');
    expect(approvalEvents).toHaveLength(1);
  });

  it('agentic loop feeds tool results back to planner', async () => {
    // First call returns tool decision, second call returns finalize
    const batches = [
      [makeToolDecision('web_search', { q: 'test' })],
      [makeFinalizeRunDecision()],
    ];
    const { deps, llmProvider } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    // LLM was called twice (once for tool, once for finalize)
    expect(llmProvider.capturedContexts.length).toBe(2);
    // Should have 2 steps: tool + finalize
    expect(result.steps).toHaveLength(2);
  });

  describe('approval pausing', () => {
    it('sets run status to paused when approval is required', async () => {
      // skill_install requires approval when toolApprovalRequirements.skill_install is true
      const batches = [[makeSkillInstallDecision(), makeFinalizeRunDecision()]];
      const agentState = makeAgentStateBundle({
        policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
      });
      const { deps } = makeDeps(batches, { agentState });

      const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

      expect(result.paused).toBe(true);
      expect(result.run.status).toBe('paused');
    });

    it('emits run.paused event when pausing', async () => {
      const batches = [[makeSkillInstallDecision(), makeFinalizeRunDecision()]];
      const agentState = makeAgentStateBundle({
        policySet: makePolicySet({ toolApprovalRequirements: { skill_install: true } }),
      });
      const { deps, events } = makeDeps(batches, { agentState });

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

  it('respond-only batch without finalize_run auto-completes the run', async () => {
    // Real LLM providers may return [respond] without finalize_run
    const batches = [[makeRespondDecision('Hello from LLM')]];
    const { deps, events } = makeDeps(batches);

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('completed');
    expect(result.paused).toBe(false);
    const failedEvents = events.filter((e) => e.type === 'run.failed');
    expect(failedEvents).toHaveLength(0);
    const completedEvents = events.filter((e) => e.type === 'run.completed');
    expect(completedEvents).toHaveLength(1);
  });

  it('max iterations exceeded still fails when tools loop endlessly', async () => {
    // Each iteration returns a tool decision, causing the loop to continue
    const batches = [
      [makeToolDecision('web_search', { q: '1' })],
      [makeToolDecision('web_search', { q: '2' })],
      [makeToolDecision('web_search', { q: '3' })],
    ];
    const { deps, events } = makeDeps(batches, { maxLoopIterations: 2 });

    const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], []);

    expect(result.run.status).toBe('failed');
    expect(result.run.error).toBe('Max loop iterations exceeded');
    const failedEvents = events.filter((e) => e.type === 'run.failed');
    expect(failedEvents).toHaveLength(1);
  });

  describe('initialDecisions parameter', () => {
    it('executes initial decisions without calling LLM in first iteration', async () => {
      // Pass initialDecisions with a respond + finalize_run
      const initial: AgentDecision[] = [makeRespondDecision('From initial'), makeFinalizeRunDecision()];
      // Provide empty batches - LLM should never be called
      const { deps, llmProvider } = makeDeps([]);

      const result = await executeRun(deps, SESSION_ID, 'user_message', '', [], [], [], initial);

      // The LLM was never called
      expect(llmProvider.capturedContexts).toHaveLength(0);
      // The decisions were executed
      expect(result.run.status).toBe('completed');
      expect(result.steps).toHaveLength(2);
      expect(result.steps[0].decision.type).toBe('respond');
      expect(result.steps[1].decision.type).toBe('finalize_run');
    });
  });
});
