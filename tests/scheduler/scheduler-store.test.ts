import { describe, it, expect, beforeEach } from 'vitest';
import { createSchedulerStore } from '@/stores/scheduler-store';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import type { StoreApi } from 'zustand/vanilla';
import type { IsoDateString, UUIDv7 } from '@/types';
import {
  StubScheduledTaskRepository,
  StubScheduledRunRepository,
  makeScheduledTask,
  makeScheduledRun,
  makeIdGen,
  makeTsGen,
} from './scheduler-test-helpers';

describe('scheduler-store', () => {
  let store: StoreApi<SchedulerStoreState>;
  let taskRepo: StubScheduledTaskRepository;
  let runRepo: StubScheduledRunRepository;

  beforeEach(() => {
    taskRepo = new StubScheduledTaskRepository();
    runRepo = new StubScheduledRunRepository();
    store = createSchedulerStore({
      taskRepo,
      runRepo,
      executeScheduledRun: async () => {},
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
  });

  describe('loadTasks', () => {
    it('populates tasks from repo', async () => {
      const task = makeScheduledTask();
      await taskRepo.put(task);

      await store.getState().loadTasks();
      expect(store.getState().tasks).toHaveLength(1);
      expect(store.getState().tasks[0].name).toBe('Daily summary');
      expect(store.getState().loading).toBe(false);
    });

    it('returns empty array when no tasks exist', async () => {
      await store.getState().loadTasks();
      expect(store.getState().tasks).toEqual([]);
    });
  });

  describe('createTask', () => {
    it('persists task and adds to state', async () => {
      const taskId = await store.getState().createTask({
        name: 'Weekly report',
        description: 'Generate weekly report',
        schedule: { type: 'interval', intervalMs: 604_800_000, cronExpression: null, scheduledAt: null },
        missedRunPolicy: 'skip',
        retryPolicy: null,
      });

      expect(taskId).toBeTruthy();
      expect(store.getState().tasks).toHaveLength(1);
      expect(store.getState().tasks[0].name).toBe('Weekly report');
      expect(store.getState().tasks[0].enabled).toBe(true);
      expect(store.getState().tasks[0].nextRunAt).not.toBeNull();

      // Verify persisted
      const persisted = await taskRepo.get(taskId);
      expect(persisted).toBeDefined();
      expect(persisted!.name).toBe('Weekly report');
    });
  });

  describe('updateTask', () => {
    it('updates persisted and store state', async () => {
      const task = makeScheduledTask();
      await taskRepo.put(task);
      await store.getState().loadTasks();

      await store.getState().updateTask(task.id, { name: 'Updated name' });

      expect(store.getState().tasks[0].name).toBe('Updated name');
      const persisted = await taskRepo.get(task.id);
      expect(persisted!.name).toBe('Updated name');
    });

    it('sets error when task not found', async () => {
      await store.getState().updateTask('nonexistent' as UUIDv7, { name: 'test' });
      expect(store.getState().error).not.toBeNull();
    });

    it('recomputes nextRunAt when schedule changes', async () => {
      const task = makeScheduledTask({
        schedule: { type: 'interval', intervalMs: 86_400_000, cronExpression: null, scheduledAt: null },
      });
      await taskRepo.put(task);
      await store.getState().loadTasks();

      const originalNextRunAt = store.getState().tasks[0].nextRunAt;

      await store.getState().updateTask(task.id, {
        schedule: { type: 'interval', intervalMs: 3_600_000, cronExpression: null, scheduledAt: null },
      });

      const updatedNextRunAt = store.getState().tasks[0].nextRunAt;
      expect(updatedNextRunAt).not.toBe(originalNextRunAt);
      expect(updatedNextRunAt).not.toBeNull();
    });
  });

  describe('deleteTask', () => {
    it('removes from repo and state', async () => {
      const task = makeScheduledTask();
      await taskRepo.put(task);
      await store.getState().loadTasks();

      await store.getState().deleteTask(task.id);

      expect(store.getState().tasks).toHaveLength(0);
      const persisted = await taskRepo.get(task.id);
      expect(persisted).toBeUndefined();
    });
  });

  describe('toggleEnabled', () => {
    it('flips enabled flag and persists', async () => {
      const task = makeScheduledTask({ enabled: true });
      await taskRepo.put(task);
      await store.getState().loadTasks();

      await store.getState().toggleEnabled(task.id);

      expect(store.getState().tasks[0].enabled).toBe(false);
      const persisted = await taskRepo.get(task.id);
      expect(persisted!.enabled).toBe(false);
    });

    it('re-enables disabled task', async () => {
      const task = makeScheduledTask({ enabled: false });
      await taskRepo.put(task);
      await store.getState().loadTasks();

      await store.getState().toggleEnabled(task.id);

      expect(store.getState().tasks[0].enabled).toBe(true);
    });
  });

  describe('selectTask', () => {
    it('sets selectedTaskId', () => {
      const id = '01942e8f-8e3a-7000-8000-000000009001' as UUIDv7;
      store.getState().selectTask(id);
      expect(store.getState().selectedTaskId).toBe(id);
    });

    it('clears selectedTaskId with null', () => {
      store.getState().selectTask('01942e8f-8e3a-7000-8000-000000009001' as UUIDv7);
      store.getState().selectTask(null);
      expect(store.getState().selectedTaskId).toBeNull();
    });
  });

  describe('loadRunsForTask', () => {
    it('populates runsForSelectedTask', async () => {
      const taskId = '01942e8f-8e3a-7000-8000-000000009001' as UUIDv7;
      const run1 = makeScheduledRun({ id: '01942e8f-8e3a-7000-8000-000000009101' as UUIDv7, taskId });
      const run2 = makeScheduledRun({ id: '01942e8f-8e3a-7000-8000-000000009102' as UUIDv7, taskId });
      await runRepo.put(run1);
      await runRepo.put(run2);

      await store.getState().loadRunsForTask(taskId);

      expect(store.getState().runsForSelectedTask).toHaveLength(2);
    });

    it('returns empty when no runs exist', async () => {
      await store.getState().loadRunsForTask('nonexistent' as UUIDv7);
      expect(store.getState().runsForSelectedTask).toEqual([]);
    });
  });
});
