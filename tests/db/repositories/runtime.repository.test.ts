import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieAgentRunRepository,
  DexieAgentRunStepRepository,
  DexieRuntimeEventLogRepository,
} from '@/lib/db/repositories/runtime.repository';
import type { AgentRun, AgentRunStep, RuntimeEventLogRecord, IsoDateString } from '@/types';

describe('DexieAgentRunRepository', () => {
  let db: AppDatabase;
  let repo: DexieAgentRunRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieAgentRunRepository(db.agentRuns);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const run: AgentRun = {
    id: makeId(1),
    sessionId: makeId(10),
    trigger: 'user_message',
    status: 'running',
    startedAt: ts,
    completedAt: null,
    toolCallsExecuted: 0,
    error: null,
    predecessorRunId: null,
    retriedFromRunId: null,
  };

  it('puts and gets a run', async () => {
    await repo.put(run);
    const result = await repo.get(run.id);
    expect(result).toBeDefined();
    expect(result!.trigger).toBe('user_message');
  });

  it('getBySessionId returns runs for a session', async () => {
    const other: AgentRun = { ...run, id: makeId(2), sessionId: makeId(99) };
    await repo.bulkPut([run, other]);
    const results = await repo.getBySessionId(makeId(10));
    expect(results).toHaveLength(1);
  });

  it('getByStatus filters correctly', async () => {
    const completed: AgentRun = { ...run, id: makeId(2), status: 'completed' };
    await repo.bulkPut([run, completed]);
    const results = await repo.getByStatus('running');
    expect(results).toHaveLength(1);
  });
});

describe('DexieAgentRunStepRepository', () => {
  let db: AppDatabase;
  let repo: DexieAgentRunStepRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieAgentRunStepRepository(db.agentRunSteps);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const step: AgentRunStep = {
    id: makeId(1),
    runId: makeId(10),
    stepNumber: 1,
    toolCallId: 'call-001',
    toolName: 'respond',
    args: { content: 'Hello' },
    result: JSON.stringify({ messageId: makeId(20) }),
    isError: false,
    startedAt: ts,
    completedAt: ts2,
  };

  it('puts and gets a step', async () => {
    await repo.put(step);
    const result = await repo.get(step.id);
    expect(result).toBeDefined();
    expect(result!.toolName).toBe('respond');
  });

  it('getByRunId returns steps for a run', async () => {
    const step2: AgentRunStep = { ...step, id: makeId(2), stepNumber: 2 };
    await repo.bulkPut([step, step2]);
    const results = await repo.getByRunId(makeId(10));
    expect(results).toHaveLength(2);
  });
});

describe('DexieRuntimeEventLogRepository', () => {
  let db: AppDatabase;
  let repo: DexieRuntimeEventLogRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieRuntimeEventLogRepository(db.runtimeEventLogs);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const log: RuntimeEventLogRecord = {
    id: makeId(1),
    eventId: makeId(2),
    runId: makeId(10),
    type: 'tool.started',
    timestamp: ts,
    payload: { toolId: 'search' },
    persistedAt: ts,
  };

  it('puts and gets an event log', async () => {
    await repo.put(log);
    const result = await repo.get(log.id);
    expect(result).toBeDefined();
    expect(result!.type).toBe('tool.started');
  });

  it('getByRunId returns logs for a run', async () => {
    const other: RuntimeEventLogRecord = { ...log, id: makeId(3), runId: makeId(99) };
    await repo.bulkPut([log, other]);
    const results = await repo.getByRunId(makeId(10));
    expect(results).toHaveLength(1);
  });

  it('getByType returns logs by type', async () => {
    const other: RuntimeEventLogRecord = { ...log, id: makeId(3), type: 'tool.completed' };
    await repo.bulkPut([log, other]);
    const results = await repo.getByType('tool.started');
    expect(results).toHaveLength(1);
  });

  it('getByTimeRange returns logs within range', async () => {
    const early: RuntimeEventLogRecord = { ...log, id: makeId(3), timestamp: '2025-01-14T00:00:00.000Z' as IsoDateString };
    const late: RuntimeEventLogRecord = { ...log, id: makeId(4), timestamp: '2025-01-17T00:00:00.000Z' as IsoDateString };
    await repo.bulkPut([log, early, late]);
    const results = await repo.getByTimeRange(
      '2025-01-15T00:00:00.000Z' as IsoDateString,
      '2025-01-16T00:00:00.000Z' as IsoDateString,
    );
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(log.id);
  });
});
