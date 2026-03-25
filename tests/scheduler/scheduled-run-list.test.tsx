import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createSchedulerStore } from '@/stores/scheduler-store';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import type { StoreApi } from 'zustand/vanilla';
import type { IsoDateString, UUIDv7 } from '@/types';
import { ScheduledRunList } from '@/components/scheduler/scheduled-run-list';
import { SchedulerTestWrapper } from './scheduler-test-wrapper';
import {
  StubScheduledTaskRepository,
  StubScheduledRunRepository,
  makeScheduledRun,
  makeIdGen,
  makeTsGen,
} from './scheduler-test-helpers';

function createTestStore(runRepo?: StubScheduledRunRepository) {
  return createSchedulerStore({
    taskRepo: new StubScheduledTaskRepository(),
    runRepo: runRepo ?? new StubScheduledRunRepository(),
    executeScheduledRun: async () => {},
    idGen: makeIdGen(),
    tsGen: makeTsGen(),
  });
}

describe('ScheduledRunList', () => {
  it('renders empty state when no runs exist', () => {
    const store = createTestStore();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledRunList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText(/no runs/i)).toBeInTheDocument();
  });

  it('renders run rows with status badges', async () => {
    const runRepo = new StubScheduledRunRepository();
    const taskId = '01942e8f-8e3a-7000-8000-000000009001' as UUIDv7;
    await runRepo.put(makeScheduledRun({
      id: '01942e8f-8e3a-7000-8000-000000009201' as UUIDv7,
      taskId,
      status: 'completed',
      startedAt: '2025-06-01T10:00:00.000Z' as IsoDateString,
      completedAt: '2025-06-01T10:01:00.000Z' as IsoDateString,
    }));
    await runRepo.put(makeScheduledRun({
      id: '01942e8f-8e3a-7000-8000-000000009202' as UUIDv7,
      taskId,
      status: 'failed',
      startedAt: '2025-06-01T11:00:00.000Z' as IsoDateString,
      completedAt: '2025-06-01T11:00:30.000Z' as IsoDateString,
      error: 'Connection timeout',
      retryCount: 1,
    }));

    const store = createTestStore(runRepo);
    await store.getState().loadRunsForTask(taskId);

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledRunList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText('failed')).toBeInTheDocument();
  });

  it('shows error message for failed runs', async () => {
    const runRepo = new StubScheduledRunRepository();
    const taskId = '01942e8f-8e3a-7000-8000-000000009001' as UUIDv7;
    await runRepo.put(makeScheduledRun({
      taskId,
      status: 'failed',
      error: 'API rate limit exceeded',
      retryCount: 2,
    }));

    const store = createTestStore(runRepo);
    await store.getState().loadRunsForTask(taskId);

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledRunList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText(/API rate limit exceeded/i)).toBeInTheDocument();
    expect(screen.getByText(/retry.*2/i)).toBeInTheDocument();
  });

  it('shows pending status badge', async () => {
    const runRepo = new StubScheduledRunRepository();
    const taskId = '01942e8f-8e3a-7000-8000-000000009001' as UUIDv7;
    await runRepo.put(makeScheduledRun({
      taskId,
      status: 'pending',
    }));

    const store = createTestStore(runRepo);
    await store.getState().loadRunsForTask(taskId);

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledRunList />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByText('pending')).toBeInTheDocument();
  });
});
