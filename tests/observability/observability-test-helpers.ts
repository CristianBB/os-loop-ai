import type {
  AgentRun,
  AgentRunStep,
  RuntimeEventLogRecord,
  RunStatus,
  RunTrigger,
  AgentDecision,
  ExecutionResult,
  UUIDv7,
  IsoDateString,
  RuntimeEventType,
} from '@/types';
import type {
  AgentRunRepository,
  AgentRunStepRepository,
  RuntimeEventLogRepository,
} from '@/lib/db/repositories/interfaces';

// Re-export stubs from runtime helpers
export {
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubRuntimeEventLogRepository,
} from '../runtime/runtime-test-helpers';

const DEFAULT_TS = '2025-01-15T10:30:00.000Z' as IsoDateString;
const DEFAULT_SESSION_ID = '01942e8f-8e3a-7000-8000-000000000100' as UUIDv7;

let runCounter = 200;
export function makeRunId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++runCounter).padStart(12, '0')}` as UUIDv7;
}

let genericCounter = 300;
export function makeGenericId(): UUIDv7 {
  return `01942e8f-8e3a-7000-8000-${String(++genericCounter).padStart(12, '0')}` as UUIDv7;
}

export function makeAgentRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    id: makeRunId(),
    sessionId: DEFAULT_SESSION_ID,
    trigger: 'user_message' as RunTrigger,
    status: 'completed' as RunStatus,
    startedAt: DEFAULT_TS,
    completedAt: '2025-01-15T10:31:00.000Z' as IsoDateString,
    decisionsExecuted: 3,
    error: null,
    ...overrides,
  };
}

export function makeAgentRunStep(overrides: Partial<AgentRunStep> = {}): AgentRunStep {
  return {
    id: makeGenericId(),
    runId: '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7,
    stepNumber: 1,
    decision: { type: 'respond', content: 'Hello!' } as AgentDecision,
    result: { type: 'respond', messageId: '01942e8f-8e3a-7000-8000-000000000400' as UUIDv7 } as ExecutionResult,
    startedAt: '2025-01-15T10:30:10.000Z' as IsoDateString,
    completedAt: '2025-01-15T10:30:15.000Z' as IsoDateString,
    ...overrides,
  };
}

export function makeEventLogRecord(overrides: Partial<RuntimeEventLogRecord> = {}): RuntimeEventLogRecord {
  return {
    id: makeGenericId(),
    eventId: makeGenericId(),
    runId: '01942e8f-8e3a-7000-8000-000000000201' as UUIDv7,
    type: 'run.created' as string,
    timestamp: DEFAULT_TS,
    payload: { sessionId: DEFAULT_SESSION_ID, trigger: 'user_message' } as Record<string, unknown>,
    persistedAt: DEFAULT_TS,
    ...overrides,
  };
}

export interface SeedDeps {
  runRepo: AgentRunRepository;
  stepRepo: AgentRunStepRepository;
  eventLogRepo: RuntimeEventLogRepository;
}

/**
 * Seeds a complete run scenario: 1 run, 3 steps, 10 events
 * covering thinking, tool, skill, assistant message, and completion events.
 * Returns the runId.
 */
export async function seedCompleteRun(deps: SeedDeps, sessionId = DEFAULT_SESSION_ID): Promise<UUIDv7> {
  const runId = makeRunId();

  const run = makeAgentRun({
    id: runId,
    sessionId,
    status: 'completed',
    startedAt: '2025-01-15T10:30:00.000Z' as IsoDateString,
    completedAt: '2025-01-15T10:31:00.000Z' as IsoDateString,
    decisionsExecuted: 3,
  });
  await deps.runRepo.put(run);

  // Step 1: tool call
  await deps.stepRepo.put(makeAgentRunStep({
    runId,
    stepNumber: 1,
    decision: { type: 'tool', toolId: 'web_search', args: { query: 'test' } },
    result: { type: 'tool', toolId: 'web_search', result: { ok: true }, error: null, duration: 50 },
    startedAt: '2025-01-15T10:30:05.000Z' as IsoDateString,
    completedAt: '2025-01-15T10:30:15.000Z' as IsoDateString,
  }));

  // Step 2: skill call
  await deps.stepRepo.put(makeAgentRunStep({
    runId,
    stepNumber: 2,
    decision: { type: 'skill', skillId: 'summarize', args: { text: 'hello' } },
    result: { type: 'skill', skillId: 'summarize', result: { ok: true }, error: null, duration: 100 },
    startedAt: '2025-01-15T10:30:20.000Z' as IsoDateString,
    completedAt: '2025-01-15T10:30:30.000Z' as IsoDateString,
  }));

  // Step 3: respond
  await deps.stepRepo.put(makeAgentRunStep({
    runId,
    stepNumber: 3,
    decision: { type: 'respond', content: 'Here is the answer.' },
    result: { type: 'respond', messageId: makeGenericId() },
    startedAt: '2025-01-15T10:30:35.000Z' as IsoDateString,
    completedAt: '2025-01-15T10:30:50.000Z' as IsoDateString,
  }));

  // Events covering the run lifecycle
  const events: Array<{ type: RuntimeEventType; ts: string; payload: Record<string, unknown> }> = [
    { type: 'run.created', ts: '2025-01-15T10:30:00.000Z', payload: { sessionId, trigger: 'user_message' } },
    { type: 'thinking.started', ts: '2025-01-15T10:30:01.000Z', payload: {} },
    { type: 'thinking.updated', ts: '2025-01-15T10:30:03.000Z', payload: { summary: 'Analyzing request' } },
    { type: 'thinking.completed', ts: '2025-01-15T10:30:04.000Z', payload: {} },
    { type: 'tool.started', ts: '2025-01-15T10:30:05.000Z', payload: { toolId: 'web_search', toolName: 'Web Search', args: { query: 'test' } } },
    { type: 'tool.completed', ts: '2025-01-15T10:30:15.000Z', payload: { toolId: 'web_search', result: { ok: true }, duration: 50 } },
    { type: 'skill.started', ts: '2025-01-15T10:30:20.000Z', payload: { skillId: 'summarize', skillName: 'Summarize' } },
    { type: 'skill.completed', ts: '2025-01-15T10:30:30.000Z', payload: { skillId: 'summarize', result: { ok: true }, duration: 100 } },
    { type: 'assistant.message.started', ts: '2025-01-15T10:30:35.000Z', payload: { messageId: 'msg-1' } },
    { type: 'run.completed', ts: '2025-01-15T10:31:00.000Z', payload: { summary: 'Done', decisionsExecuted: 3, duration: 60000 } },
  ];

  for (const evt of events) {
    await deps.eventLogRepo.put(makeEventLogRecord({
      runId,
      type: evt.type,
      timestamp: evt.ts as IsoDateString,
      payload: evt.payload,
    }));
  }

  return runId;
}
