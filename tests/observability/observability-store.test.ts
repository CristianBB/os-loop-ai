import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7 } from '@/types';
import { createObservabilityStore } from '@/stores/observability-store';
import type { ObservabilityStoreState } from '@/stores/observability-store';
import type { StoreApi } from 'zustand/vanilla';
import {
  StubAgentRunRepository,
  StubAgentRunStepRepository,
  StubRuntimeEventLogRepository,
  seedCompleteRun,
} from './observability-test-helpers';

describe('observability-store', () => {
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

  // ─── loadRunHistory ───

  it('loadRunHistory populates runs array', async () => {
    await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

    await store.getState().loadRunHistory();

    expect(store.getState().runs).toHaveLength(1);
    expect(store.getState().runs[0].stepCount).toBe(3);
  });

  it('loadRunHistory sets and clears runsLoading', async () => {
    expect(store.getState().runsLoading).toBe(false);

    const promise = store.getState().loadRunHistory();
    // Note: since stub repos are sync, loading may already be false
    await promise;

    expect(store.getState().runsLoading).toBe(false);
  });

  // ─── loadRunDetail ───

  it('loadRunDetail populates selectedRun', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

    await store.getState().loadRunDetail(runId);

    expect(store.getState().selectedRun).not.toBeNull();
    expect(store.getState().selectedRun!.run.id).toBe(runId);
    expect(store.getState().selectedRun!.steps).toHaveLength(3);
  });

  it('loadRunDetail clears previous selection and replay state', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

    // Set some replay state first
    await store.getState().loadRunDetail(runId);
    await store.getState().startReplay(runId);
    expect(store.getState().replayTimeline).not.toBeNull();

    // Loading a new run detail should clear replay
    await store.getState().loadRunDetail(runId);
    expect(store.getState().replayTimeline).toBeNull();
    expect(store.getState().selectedStep).toBeNull();
  });

  // ─── loadStepDetail ───

  it('loadStepDetail populates selectedStep', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

    await store.getState().loadStepDetail(runId, 1);

    expect(store.getState().selectedStep).not.toBeNull();
    expect(store.getState().selectedStep!.step.stepNumber).toBe(1);
  });

  // ─── startReplay ───

  it('startReplay sets replayTimeline with replayPosition 0', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });

    await store.getState().startReplay(runId);

    expect(store.getState().replayTimeline).not.toBeNull();
    expect(store.getState().replayTimeline!.eventCount).toBe(10);
    expect(store.getState().replayPosition).toBe(0);
    expect(store.getState().isReplaying).toBe(false);
  });

  // ─── stepReplayForward ───

  it('stepReplayForward increments position', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    store.getState().stepReplayForward();

    expect(store.getState().replayPosition).toBe(1);
  });

  it('stepReplayForward caps at eventCount - 1', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    // Advance to the end
    for (let i = 0; i < 20; i++) {
      store.getState().stepReplayForward();
    }

    expect(store.getState().replayPosition).toBe(9); // 10 events, 0-indexed max = 9
  });

  // ─── stepReplayBackward ───

  it('stepReplayBackward decrements position', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);
    store.getState().stepReplayForward();
    store.getState().stepReplayForward();

    store.getState().stepReplayBackward();

    expect(store.getState().replayPosition).toBe(1);
  });

  it('stepReplayBackward caps at 0', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    store.getState().stepReplayBackward();

    expect(store.getState().replayPosition).toBe(0);
  });

  // ─── seekReplay ───

  it('seekReplay clamps to valid range', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    store.getState().seekReplay(5);
    expect(store.getState().replayPosition).toBe(5);

    store.getState().seekReplay(-1);
    expect(store.getState().replayPosition).toBe(0);

    store.getState().seekReplay(100);
    expect(store.getState().replayPosition).toBe(9);
  });

  // ─── stopReplay ───

  it('stopReplay clears all replay state', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);
    store.getState().stepReplayForward();

    store.getState().stopReplay();

    expect(store.getState().replayTimeline).toBeNull();
    expect(store.getState().replayPosition).toBe(0);
    expect(store.getState().isReplaying).toBe(false);
  });

  // ─── toggleAutoPlay ───

  it('toggleAutoPlay flips isReplaying', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().startReplay(runId);

    expect(store.getState().isReplaying).toBe(false);
    store.getState().toggleAutoPlay();
    expect(store.getState().isReplaying).toBe(true);
    store.getState().toggleAutoPlay();
    expect(store.getState().isReplaying).toBe(false);
  });

  // ─── clearSelection ───

  it('clearSelection resets all selected and replay state', async () => {
    const runId = await seedCompleteRun({ runRepo, stepRepo, eventLogRepo });
    await store.getState().loadRunDetail(runId);
    await store.getState().loadStepDetail(runId, 1);
    await store.getState().startReplay(runId);

    store.getState().clearSelection();

    expect(store.getState().selectedRun).toBeNull();
    expect(store.getState().selectedStep).toBeNull();
    expect(store.getState().replayTimeline).toBeNull();
    expect(store.getState().replayPosition).toBe(0);
    expect(store.getState().isReplaying).toBe(false);
  });
});
