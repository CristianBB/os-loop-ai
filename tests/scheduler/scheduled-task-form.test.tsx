import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSchedulerStore } from '@/stores/scheduler-store';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import type { StoreApi } from 'zustand/vanilla';
import type { IsoDateString, UUIDv7 } from '@/types';
import { ScheduledTaskForm } from '@/components/scheduler/scheduled-task-form';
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

describe('ScheduledTaskForm', () => {
  let store: StoreApi<SchedulerStoreState>;

  beforeEach(() => {
    store = createTestStore();
  });

  it('renders create form with all fields', () => {
    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskForm onClose={() => {}} />
      </SchedulerTestWrapper>,
    );

    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/description/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/schedule type/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/missed run policy/i)).toBeInTheDocument();
  });

  it('shows interval input when interval type selected', () => {
    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskForm onClose={() => {}} />
      </SchedulerTestWrapper>,
    );

    // Default is interval
    expect(screen.getByLabelText(/interval/i)).toBeInTheDocument();
  });

  it('shows cron input when cron type selected', async () => {
    const user = userEvent.setup();
    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskForm onClose={() => {}} />
      </SchedulerTestWrapper>,
    );

    const typeSelect = screen.getByLabelText(/schedule type/i);
    await user.selectOptions(typeSelect, 'cron');

    expect(screen.getByLabelText(/cron expression/i)).toBeInTheDocument();
  });

  it('shows date input when once type selected', async () => {
    const user = userEvent.setup();
    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskForm onClose={() => {}} />
      </SchedulerTestWrapper>,
    );

    const typeSelect = screen.getByLabelText(/schedule type/i);
    await user.selectOptions(typeSelect, 'once');

    expect(screen.getByLabelText(/scheduled at/i)).toBeInTheDocument();
  });

  it('submits form and creates task', async () => {
    const user = userEvent.setup();
    const onClose = { called: false };

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskForm onClose={() => { onClose.called = true; }} />
      </SchedulerTestWrapper>,
    );

    await user.clear(screen.getByLabelText(/name/i));
    await user.type(screen.getByLabelText(/name/i), 'Test task');
    await user.clear(screen.getByLabelText(/description/i));
    await user.type(screen.getByLabelText(/description/i), 'A test scheduled task');

    await user.click(screen.getByRole('button', { name: /create/i }));

    await waitFor(() => {
      expect(store.getState().tasks).toHaveLength(1);
    });
    expect(store.getState().tasks[0].name).toBe('Test task');
  });

  it('pre-fills values in edit mode', async () => {
    const taskRepo = new StubScheduledTaskRepository();
    const task = makeScheduledTask({ name: 'Existing task', description: 'Existing desc' });
    await taskRepo.put(task);
    store = createTestStore(taskRepo);
    await store.getState().loadTasks();

    render(
      <SchedulerTestWrapper store={store}>
        <ScheduledTaskForm onClose={() => {}} editTask={task} />
      </SchedulerTestWrapper>,
    );

    expect((screen.getByLabelText(/name/i) as HTMLInputElement).value).toBe('Existing task');
    expect((screen.getByLabelText(/description/i) as HTMLTextAreaElement).value).toBe('Existing desc');
  });
});
