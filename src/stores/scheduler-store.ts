import { createStore } from 'zustand/vanilla';
import type { UUIDv7, IsoDateString, ScheduledTask, ScheduledRun } from '@/types';
import type {
  ScheduledTaskRepository,
  ScheduledRunRepository,
} from '@/lib/db/repositories/interfaces';
import {
  createScheduledTask as buildScheduledTask,
  computeNextRunAt,
} from '@/lib/scheduler/core/scheduler-service';
import type { CreateTaskInput, UpdateTaskInput } from '@/lib/scheduler/core/scheduler-service';
import { startReconciliationLoop } from '@/lib/scheduler/engine/scheduler-reconciler';
import type { ReconcilerDeps } from '@/lib/scheduler/engine/scheduler-reconciler';

export interface SchedulerStoreDeps {
  taskRepo: ScheduledTaskRepository;
  runRepo: ScheduledRunRepository;
  executeScheduledRun: (task: ScheduledTask, run: ScheduledRun) => Promise<void>;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface SchedulerStoreState {
  tasks: ScheduledTask[];
  selectedTaskId: UUIDv7 | null;
  runsForSelectedTask: ScheduledRun[];
  loading: boolean;
  error: string | null;
  reconcilerCleanup: (() => void) | null;

  loadTasks(): Promise<void>;
  loadRunsForTask(taskId: UUIDv7): Promise<void>;
  createTask(input: CreateTaskInput): Promise<UUIDv7>;
  updateTask(id: UUIDv7, patch: UpdateTaskInput): Promise<void>;
  deleteTask(id: UUIDv7): Promise<void>;
  toggleEnabled(id: UUIDv7): Promise<void>;
  selectTask(id: UUIDv7 | null): void;
  startReconciler(): void;
  stopReconciler(): void;
}

export function createSchedulerStore(deps: SchedulerStoreDeps) {
  const { taskRepo, runRepo, executeScheduledRun, idGen, tsGen } = deps;

  const reconcilerDeps: ReconcilerDeps = {
    taskRepo,
    runRepo,
    executeScheduledRun,
    idGen,
    tsGen,
  };

  return createStore<SchedulerStoreState>((set, get) => ({
    tasks: [],
    selectedTaskId: null,
    runsForSelectedTask: [],
    loading: false,
    error: null,
    reconcilerCleanup: null,

    async loadTasks() {
      set({ loading: true, error: null });
      try {
        const tasks = await taskRepo.getAll();
        set({ tasks, loading: false });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err), loading: false });
      }
    },

    async loadRunsForTask(taskId: UUIDv7) {
      try {
        const runs = await runRepo.getByTaskId(taskId);
        set({ runsForSelectedTask: runs });
      } catch (err) {
        set({ error: err instanceof Error ? err.message : String(err) });
      }
    },

    async createTask(input: CreateTaskInput) {
      const task = buildScheduledTask(input, idGen, tsGen);
      await taskRepo.put(task);
      const tasks = await taskRepo.getAll();
      set({ tasks, error: null });
      return task.id;
    },

    async updateTask(id: UUIDv7, patch: UpdateTaskInput) {
      const existing = await taskRepo.get(id);
      if (!existing) {
        set({ error: `Task not found: ${id}` });
        return;
      }

      const updated: ScheduledTask = {
        ...existing,
        ...patch,
        updatedAt: tsGen(),
      };

      // Recompute nextRunAt if schedule changed
      if (patch.schedule) {
        updated.nextRunAt = computeNextRunAt(patch.schedule, tsGen());
      }

      await taskRepo.put(updated);
      const tasks = await taskRepo.getAll();
      set({ tasks, error: null });
    },

    async deleteTask(id: UUIDv7) {
      await taskRepo.delete(id);
      const tasks = await taskRepo.getAll();
      const selectedTaskId = get().selectedTaskId === id ? null : get().selectedTaskId;
      set({ tasks, selectedTaskId, error: null });
    },

    async toggleEnabled(id: UUIDv7) {
      const existing = await taskRepo.get(id);
      if (!existing) {
        set({ error: `Task not found: ${id}` });
        return;
      }

      const updated: ScheduledTask = {
        ...existing,
        enabled: !existing.enabled,
        updatedAt: tsGen(),
      };

      // Recompute nextRunAt when re-enabling
      if (updated.enabled && !updated.nextRunAt) {
        updated.nextRunAt = computeNextRunAt(updated.schedule, tsGen());
      }

      await taskRepo.put(updated);
      const tasks = await taskRepo.getAll();
      set({ tasks, error: null });
    },

    selectTask(id: UUIDv7 | null) {
      set({ selectedTaskId: id });
    },

    startReconciler() {
      const cleanup = startReconciliationLoop(reconcilerDeps);
      set({ reconcilerCleanup: cleanup });
    },

    stopReconciler() {
      const { reconcilerCleanup } = get();
      if (reconcilerCleanup) {
        reconcilerCleanup();
        set({ reconcilerCleanup: null });
      }
    },
  }));
}
