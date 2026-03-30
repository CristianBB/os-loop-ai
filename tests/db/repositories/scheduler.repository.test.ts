import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieScheduledTaskRepository,
  DexieScheduledRunRepository,
} from '@/lib/db/repositories/scheduler.repository';
import type { ScheduledTask, ScheduledRun, IsoDateString } from '@/types';

describe('DexieScheduledTaskRepository', () => {
  let db: AppDatabase;
  let repo: DexieScheduledTaskRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieScheduledTaskRepository(db.scheduledTasks);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const task: ScheduledTask = {
    id: makeId(1),
    name: 'daily-check',
    description: 'Run daily',
    schedule: { type: 'cron', intervalMs: null, cronExpression: '0 9 * * *', scheduledAt: null },
    enabled: true,
    lastRunId: null,
    nextRunAt: '2025-01-16T09:00:00.000Z' as IsoDateString,
    missedRunPolicy: 'skip',
    retryPolicy: null,
    createdAt: ts,
    updatedAt: ts,
  };

  it('puts and gets a task', async () => {
    await repo.put(task);
    const result = await repo.get(task.id);
    expect(result).toBeDefined();
    expect(result!.name).toBe('daily-check');
  });

  it('getEnabled returns only enabled tasks', async () => {
    const disabled: ScheduledTask = { ...task, id: makeId(2), enabled: false };
    await repo.bulkPut([task, disabled]);
    const results = await repo.getEnabled();
    expect(results).toHaveLength(1);
    expect(results[0].enabled).toBe(true);
  });

  it('getDueBy returns tasks due before timestamp', async () => {
    const future: ScheduledTask = {
      ...task,
      id: makeId(2),
      nextRunAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
    };
    await repo.bulkPut([task, future]);
    const due = await repo.getDueBy('2025-01-17T00:00:00.000Z' as IsoDateString);
    expect(due).toHaveLength(1);
    expect(due[0].id).toBe(task.id);
  });
});

describe('DexieScheduledRunRepository', () => {
  let db: AppDatabase;
  let repo: DexieScheduledRunRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieScheduledRunRepository(db.scheduledRuns);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const run: ScheduledRun = {
    id: makeId(1),
    taskId: makeId(10),
    status: 'pending',
    startedAt: null,
    completedAt: null,
    error: null,
    retryCount: 0,
  };

  it('puts and gets a run', async () => {
    await repo.put(run);
    const result = await repo.get(run.id);
    expect(result).toBeDefined();
    expect(result!.status).toBe('pending');
  });

  it('getByTaskId returns runs for a task', async () => {
    const other: ScheduledRun = { ...run, id: makeId(2), taskId: makeId(99) };
    await repo.bulkPut([run, other]);
    const results = await repo.getByTaskId(makeId(10));
    expect(results).toHaveLength(1);
  });

  it('getByStatus filters correctly', async () => {
    const running: ScheduledRun = { ...run, id: makeId(2), status: 'running' };
    await repo.bulkPut([run, running]);
    const results = await repo.getByStatus('pending');
    expect(results).toHaveLength(1);
  });
});
