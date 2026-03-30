import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { StoreApi } from 'zustand/vanilla';
import type { ObservabilityStoreState } from '@/stores/observability-store';
import { createObservabilityStore } from '@/stores/observability-store';
import { TestObservabilityProviders } from './observability-test-wrapper';
import {
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubRuntimeEventLogRepository,
  seedCompleteRun,
  makeAgentRun,
} from './observability-test-helpers';
import { RunHistoryList } from '@/components/observability/run-history-list';
import type { IsoDateString } from '@/types';

describe('RunHistoryList', () => {
  let store: StoreApi<ObservabilityStoreState>;
  let runRepo: StubAgentRunRepository;
  let stepRepo: StubAgentRunStepRepository;
  let eventLogRepo: StubRuntimeEventLogRepository;

  beforeEach(() => {
    runRepo = new StubAgentRunRepository();
    stepRepo = new StubAgentRunStepRepository();
    eventLogRepo = new StubRuntimeEventLogRepository();
    store = createObservabilityStore({ runRepo, runStepRepo: stepRepo, eventLogRepo });
  });

  it('renders run list with status indicators', async () => {
    await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().loadRunHistory();

    render(
      <TestObservabilityProviders store={store}>
        <RunHistoryList />
      </TestObservabilityProviders>,
    );

    expect(screen.getByText('completed')).toBeDefined();
    expect(screen.getByText('user_message')).toBeDefined();
  });

  it('shows empty state when no runs', () => {
    render(
      <TestObservabilityProviders store={store}>
        <RunHistoryList />
      </TestObservabilityProviders>,
    );

    expect(screen.getByText('No runs yet')).toBeDefined();
  });

  it('clicking a run triggers loadRunDetail', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().loadRunHistory();

    render(
      <TestObservabilityProviders store={store}>
        <RunHistoryList />
      </TestObservabilityProviders>,
    );

    const runRow = screen.getByTestId(`run-row-${runId}`);
    fireEvent.click(runRow);

    // Wait for async loadRunDetail to complete
    await new Promise((r) => setTimeout(r, 50));
    expect(store.getState().selectedRun).not.toBeNull();
    expect(store.getState().selectedRun?.run.id).toBe(runId);
  });
});
