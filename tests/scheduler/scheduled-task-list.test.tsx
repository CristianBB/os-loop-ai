import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSchedulerStore } from '@/stores/scheduler-store';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import type { StoreApi } from 'zustand/vanilla';
import type { IsoDateString, UUIDv7 } from '@/types';
import { ScheduledTaskList } from '@/components/scheduler/scheduled-task-list';
import { SchedulerTestWrapper } from './scheduler-test-wrapper';
import {
  StubScheduledTaskRepository,
  StubScheduledRunRepository,
  makeScheduledTask,
  makeIdGen,
  makeTsGen,
} from './scheduler-test-helpers';

function createTestStore(taskRepo?: StubScheduledTaskRepository) {
  return createSchedulerStore({
    taskRepo: taskRepo ?? new StubScheduledTaskRepository(),
    runRepo: new StubScheduledRunRepository(),
    executeScheduledRun: async () => {},
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  });
}

describe('ScheduledTaskList', () => {
  let store: StoreApi<SchedulerStoreState>;

  it('renders empty state when no tasks exist', async () => {
    store = createTestStore();
    await store.getState().loadTasks();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText(/no scheduled tasks/i)).toBeInTheDocument();
  });

  it('renders task names', async () => {
    const taskRepo = new StubScheduledTaskRepository();
    await taskRepo.put(makeScheduledTask({ name: 'Daily report' }));
    store = createTestStore(taskRepo);
    await store.getState().loadTasks();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText('Daily report')).toBeInTheDocument();
  });

  it('shows "Paused" badge for disabled tasks', async () => {
    const taskRepo = new StubScheduledTaskRepository();
    await taskRepo.put(makeScheduledTask({ name: 'Paused task', enabled: false }));
    store = createTestStore(taskRepo);
    await store.getState().loadTasks();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText('Paused')).toBeInTheDocument();
  });

  it('shows next run time for enabled tasks', async () => {
    const taskRepo = new StubScheduledTaskRepository();
    await taskRepo.put(makeScheduledTask({
      name: 'Active task',
      enabled: true,
      nextRunAt: '2025-06-02T10:00:00.000Z' as IsoDateString,
    }));
    store = createTestStore(taskRepo);
    await store.getState().loadTasks();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText(/next.*2025-06-02/i)).toBeInTheDocument();
  });

  it('shows missed-run policy badge', async () => {
    const taskRepo = new StubScheduledTaskRepository();
    await taskRepo.put(makeScheduledTask({ name: 'Catch-up task', missedRunPolicy: 'catch_up' }));
    store = createTestStore(taskRepo);
    await store.getState().loadTasks();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText('catch_up')).toBeInTheDocument();
  });

  it('shows retry policy info when present', async () => {
    const taskRepo = new StubScheduledTaskRepository();
    await taskRepo.put(makeScheduledTask({
      name: 'Retry task',
      retryPolicy: { maxRetries: 3, backoffType: 'exponential', baseDelayMs: 1000, maxDelayMs: 30000 },
    }));
    store = createTestStore(taskRepo);
    await store.getState().loadTasks();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText(/retry.*3/i)).toBeInTheDocument();
  });
});
