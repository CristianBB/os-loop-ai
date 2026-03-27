import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createStore } from 'zustand/vanilla';
import type { SchedulerStoreState } from '@/stores/scheduler-store';
import { SchedulerStoreContext } from '@/stores/scheduler-store-context';
import { SchedulerSection } from '@/components/settings/scheduler-section';
import type { ScheduledTask, IsoDateString, UUIDv7 } from '@/types';

const TASK_A: ScheduledTask = {
  id: '01942e8f-0001-7000-8000-000000000020' as UUIDv7,
  name: 'Daily backup',
  description: 'Back up all agent data nightly',
  schedule: {
    type: 'cron',
    intervalMs: null,
    cronExpression: '0 0 * * *',
    scheduledAt: null,
  },
  enabled: true,
  lastRunId: null,
  nextRunAt: '2025-03-02T00:00:00.000Z' as IsoDateString,
  missedRunPolicy: 'skip',
  retryPolicy: null,
  executionMode: 'local',
  systemToolScope: null,
  createdAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
  updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
};

function makeSchedulerStore(overrides: Partial<SchedulerStoreState> = {}) {
  return createStore<SchedulerStoreState>()(() => ({
    tasks: [],
    selectedTaskId: null,
    runsForSelectedTask: [],
    loading: false,
    error: null,
    reconcilerCleanup: null,
    loadTasks: vi.fn(),
    loadRunsForTask: vi.fn(),
    createTask: vi.fn(),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
    toggleEnabled: vi.fn(),
    selectTask: vi.fn(),
    startReconciler: vi.fn(),
    stopReconciler: vi.fn(),
    ...overrides,
  }));
}

function renderWithStore(store: ReturnType<typeof makeSchedulerStore>) {
  return render(
    <SchedulerStoreContext.Provider value={store}>
      <SchedulerSection />
    </SchedulerStoreContext.Provider>,
  );
}

describe('SchedulerSection', () => {
  it('renders task list', () => {
    const store = makeSchedulerStore({ tasks: [TASK_A] });
    renderWithStore(store);

    expect(screen.getByText('Daily backup')).toBeInTheDocument();
    expect(screen.getByText(/cron: 0 0 \* \* \*/i)).toBeInTheDocument();
  });

  it('shows empty state when no tasks', () => {
    const store = makeSchedulerStore({ tasks: [] });
    renderWithStore(store);

    expect(
      screen.getByText(/no scheduled tasks/i),
    ).toBeInTheDocument();
  });

  it('shows nextRunAt for tasks', () => {
    const store = makeSchedulerStore({ tasks: [TASK_A] });
    renderWithStore(store);

    // The component renders formatDateTime(task.nextRunAt) via toLocaleString()
    // which will produce a locale-dependent string containing the date parts.
    // We check that "Next run:" label is present alongside a non-dash value.
    const container = screen.getByText(/next run:/i);
    expect(container.textContent).not.toContain('Next run: \u2014');
  });
});
