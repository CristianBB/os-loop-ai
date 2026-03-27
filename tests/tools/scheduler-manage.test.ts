import { describe, it, expect, vi } from 'vitest';
import type { UUIDv7, ScheduledTask, IsoDateString } from '@/types';
import { createSchedulerManageHandler } from '@/lib/tools/handlers/runtime/scheduler-manage';
import type { SchedulerManageDeps } from '@/lib/tools/handlers/runtime/scheduler-manage';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';

const MOCK_CONTEXT: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000001000' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000001001' as UUIDv7,
  policySet: null,
};

function makeTask(overrides?: Partial<ScheduledTask>): ScheduledTask {
  return {
    id: '01942e8f-0000-7000-8000-000000002000' as UUIDv7,
    name: 'Test task',
    description: 'A test task',
    schedule: { type: 'interval', intervalMs: 60_000, cronExpression: null, scheduledAt: null },
    enabled: true,
    lastRunId: null,
    nextRunAt: '2025-06-01T12:01:00.000Z' as IsoDateString,
    missedRunPolicy: 'skip',
    retryPolicy: null,
    executionMode: 'local',
    systemToolScope: null,
    createdAt: '2025-06-01T12:00:00.000Z' as IsoDateString,
    updatedAt: '2025-06-01T12:00:00.000Z' as IsoDateString,
    ...overrides,
  };
}

function createMockDeps(): SchedulerManageDeps {
  return {
    createTask: vi.fn().mockResolvedValue('01942e8f-0000-7000-8000-000000002000' as UUIDv7),
    updateTask: vi.fn().mockResolvedValue(undefined),
    deleteTask: vi.fn().mockResolvedValue(undefined),
    listTasks: vi.fn().mockResolvedValue([makeTask()]),
    getTask: vi.fn().mockResolvedValue(makeTask()),
  };
}

describe('scheduler-manage tool handler', () => {
  describe('action: create', () => {
    it('creates a task and returns taskId', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'create',
        name: 'Daily check',
        description: 'Run daily health check',
        schedule: { type: 'interval', intervalMs: 86_400_000, cronExpression: null, scheduledAt: null },
        missedRunPolicy: 'skip',
      }, MOCK_CONTEXT) as { success: boolean; taskId: string };

      expect(result.success).toBe(true);
      expect(result.taskId).toBe('01942e8f-0000-7000-8000-000000002000');
      expect(deps.createTask).toHaveBeenCalledWith({
        name: 'Daily check',
        description: 'Run daily health check',
        schedule: { type: 'interval', intervalMs: 86_400_000, cronExpression: null, scheduledAt: null },
        missedRunPolicy: 'skip',
        retryPolicy: null,
        executionMode: undefined,
        systemToolScope: null,
      });
    });

    it('returns error when required fields are missing', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'create',
        name: 'Incomplete',
      }, MOCK_CONTEXT) as { success: boolean; error: string };

      expect(result.success).toBe(false);
      expect(result.error).toContain('requires');
      expect(deps.createTask).not.toHaveBeenCalled();
    });
  });

  describe('action: update', () => {
    it('updates a task', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'update',
        taskId: '01942e8f-0000-7000-8000-000000002000',
        name: 'Updated name',
        enabled: false,
      }, MOCK_CONTEXT) as { success: boolean };

      expect(result.success).toBe(true);
      expect(deps.updateTask).toHaveBeenCalledWith(
        '01942e8f-0000-7000-8000-000000002000',
        { name: 'Updated name', enabled: false },
      );
    });

    it('returns error when taskId is missing', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'update',
        name: 'test',
      }, MOCK_CONTEXT) as { success: boolean; error: string };

      expect(result.success).toBe(false);
      expect(result.error).toContain('taskId');
    });
  });

  describe('action: delete', () => {
    it('deletes a task', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'delete',
        taskId: '01942e8f-0000-7000-8000-000000002000',
      }, MOCK_CONTEXT) as { success: boolean };

      expect(result.success).toBe(true);
      expect(deps.deleteTask).toHaveBeenCalledWith('01942e8f-0000-7000-8000-000000002000');
    });

    it('returns error when taskId is missing', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'delete',
      }, MOCK_CONTEXT) as { success: boolean; error: string };

      expect(result.success).toBe(false);
      expect(result.error).toContain('taskId');
    });
  });

  describe('action: list', () => {
    it('returns all tasks', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'list',
      }, MOCK_CONTEXT) as { success: boolean; tasks: ScheduledTask[] };

      expect(result.success).toBe(true);
      expect(result.tasks).toHaveLength(1);
      expect(result.tasks[0].name).toBe('Test task');
    });
  });

  describe('action: get', () => {
    it('returns a single task', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'get',
        taskId: '01942e8f-0000-7000-8000-000000002000',
      }, MOCK_CONTEXT) as { success: boolean; task: ScheduledTask };

      expect(result.success).toBe(true);
      expect(result.task.name).toBe('Test task');
    });

    it('returns error when task not found', async () => {
      const deps = createMockDeps();
      (deps.getTask as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'get',
        taskId: 'nonexistent',
      }, MOCK_CONTEXT) as { success: boolean; error: string };

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('returns error when taskId is missing', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'get',
      }, MOCK_CONTEXT) as { success: boolean; error: string };

      expect(result.success).toBe(false);
      expect(result.error).toContain('taskId');
    });
  });

  describe('unknown action', () => {
    it('returns error for unknown action', async () => {
      const deps = createMockDeps();
      const handler = createSchedulerManageHandler(deps);

      const result = await handler.execute({
        action: 'explode',
      }, MOCK_CONTEXT) as { success: boolean; error: string };

      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown action');
    });
  });
});
