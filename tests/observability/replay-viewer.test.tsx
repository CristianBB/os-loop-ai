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
} from './observability-test-helpers';
import { ReplayViewer } from '@/components/observability/replay-viewer';

describe('ReplayViewer', () => {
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

  it('shows "Viewing History" indicator', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    render(
      <TestObservabilityProviders store={store}>
        <ReplayViewer />
      </TestObservabilityProviders>,
    );

    expect(screen.getByText('Viewing History')).toBeDefined();
  });

  it('renders events up to current replayPosition', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    // Position 0 = first event only (run.created)
    render(
      <TestObservabilityProviders store={store}>
        <ReplayViewer />
      </TestObservabilityProviders>,
    );

    // At position 0, we should see 1 event displayed
    const eventElements = screen.getAllByTestId('timeline-event');
    expect(eventElements).toHaveLength(1);
  });

  it('step forward reveals next event', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    const { rerender } = render(
      <TestObservabilityProviders store={store}>
        <ReplayViewer />
      </TestObservabilityProviders>,
    );

    const stepForward = screen.getByTestId('replay-step-forward');
    fireEvent.click(stepForward);

    rerender(
      <TestObservabilityProviders store={store}>
        <ReplayViewer />
      </TestObservabilityProviders>,
    );

    const eventElements = screen.getAllByTestId('timeline-event');
    expect(eventElements).toHaveLength(2);
  });

  it('shows replay controls', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    render(
      <TestObservabilityProviders store={store}>
        <ReplayViewer />
      </TestObservabilityProviders>,
    );

    expect(screen.getByTestId('replay-step-forward')).toBeDefined();
    expect(screen.getByTestId('replay-step-backward')).toBeDefined();
    expect(screen.getByTestId('replay-play-pause')).toBeDefined();
    expect(screen.getByText('Event 1 of 10')).toBeDefined();
  });
});
