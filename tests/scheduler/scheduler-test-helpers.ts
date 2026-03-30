import type {
  ScheduledTask,
  ScheduledRun,
  ScheduledRunStatus,
  ScheduleDefinition,
  MissedRunPolicy,
  RetryPolicy,
  SystemToolScope,
  UUIDv7,
  IsoDateString,
} from '@/types';
import type {
  ScheduledTaskRepository,
  ScheduledRunRepository,
} from '@/lib/db/repositories/interfaces';

let idCounter = 7000;
export function makeIdGen(): () => UUIDv7 {
  let c = idCounter;
  idCounter += 1000;
  return () => `01942e8f-8e3a-7000-8000-${String(++c).padStart(12, '0')}` as UUIDv7;
}

export function makeTsGen(): () => IsoDateString {
  let counter = 0;
  return () => `2025-06-01T12:00:${String(counter++).padStart(2, '0')}.000Z` as IsoDateString;
}

export function makeScheduledTask(overrides?: Partial<ScheduledTask>): ScheduledTask {
  const now = '2025-06-01T12:00:00.000Z' as IsoDateString;
  return {
    id: '01942e8f-8e3a-7000-8000-000000009001' as UUIDv7,
    name: 'Daily summary',
    description: 'Generate a daily summary of activity',
    schedule: {
      type: 'interval',
      intervalMs: 86_400_000,
      cronExpression: null,
      scheduledAt: null,
    },
    enabled: true,
    lastRunId: null,
    nextRunAt: '2025-06-01T12:00:00.000Z' as IsoDateString,
    missedRunPolicy: 'skip',
    retryPolicy: null,
    executionMode: 'local',
    systemToolScope: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function makeScheduledRun(overrides?: Partial<ScheduledRun>): ScheduledRun {
  return {
    id: '01942e8f-8e3a-7000-8000-000000009101' as UUIDv7,
    taskId: '01942e8f-8e3a-7000-8000-000000009001' as UUIDv7,
    status: 'pending' as ScheduledRunStatus,
    startedAt: null,
    completedAt: null,
    error: null,
    retryCount: 0,
    ...overrides,
  };
}

export interface CreateTaskInput {
  name: string;
  description: string;
  schedule: ScheduleDefinition;
  missedRunPolicy: MissedRunPolicy;
  retryPolicy: RetryPolicy | null;
  systemToolScope?: SystemToolScope | null;
}

export function makeCreateTaskInput(overrides?: Partial<CreateTaskInput>): CreateTaskInput {
  return {
    name: 'Daily summary',
    description: 'Generate a daily summary of activity',
    schedule: {
      type: 'interval',
      intervalMs: 86_400_000,
      cronExpression: null,
      scheduledAt: null,
    },
    missedRunPolicy: 'skip',
    retryPolicy: null,
    ...overrides,
  };
}

export class StubScheduledTaskRepository implements ScheduledTaskRepository {
  private store = new Map<string, ScheduledTask>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: ScheduledTask) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: ScheduledTask[]) { return Promise.all(entities.map((e) => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }

  async getEnabled() {
    return [...this.store.values()].filter((t) => t.enabled);
  }

  async getDueBy(timestamp: IsoDateString) {
    return [...this.store.values()].filter(
      (t) => t.nextRunAt !== null && t.nextRunAt <= timestamp,
    );
  }
}

export class StubScheduledRunRepository implements ScheduledRunRepository {
  private store = new Map<string, ScheduledRun>();

  async get(id: string) { return this.store.get(id); }
  async getAll() { return [...this.store.values()]; }
  async put(entity: ScheduledRun) { this.store.set(entity.id, entity); return entity.id; }
  async bulkPut(entities: ScheduledRun[]) { return Promise.all(entities.map((e) => this.put(e))); }
  async delete(id: string) { this.store.delete(id); }
  async count() { return this.store.size; }
  async clear() { this.store.clear(); }

  async getByTaskId(taskId: UUIDv7) {
    return [...this.store.values()].filter((r) => r.taskId === taskId);
  }

  async getByStatus(status: ScheduledRunStatus) {
    return [...this.store.values()].filter((r) => r.status === status);
  }
}
