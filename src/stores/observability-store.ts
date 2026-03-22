import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { UUIDv7 } from '@/types';
import type {
  AgentRunRepository,
  AgentRunStepRepository,
  RuntimeEventLogRepository,
} from '@/lib/db/repositories/interfaces';
import {
  getRunHistory,
  getRunDetail,
  getStepDetail,
  getRunEvents,
} from '@/lib/observability/observability-service';
import type { RunHistoryEntry, RunDetail, StepDetail } from '@/lib/observability/observability-service';
import { buildReplayTimeline } from '@/lib/observability/replay-builder';
import type { ReplayTimeline } from '@/lib/observability/replay-builder';

export interface ObservabilityStoreDeps {
  runRepo: AgentRunRepository;
  runStepRepo: AgentRunStepRepository;
  eventLogRepo: RuntimeEventLogRepository;
}

export interface ObservabilityStoreState {
  runs: RunHistoryEntry[];
  runsLoading: boolean;

  selectedRun: RunDetail | null;
  selectedRunLoading: boolean;

  selectedStep: StepDetail | null;

  replayTimeline: ReplayTimeline | null;
  replayPosition: number;
  isReplaying: boolean;
  replaySpeed: number;

  error: string | null;

  loadRunHistory(sessionId?: UUIDv7): Promise<void>;
  loadRunDetail(runId: UUIDv7): Promise<void>;
  loadStepDetail(runId: UUIDv7, stepNumber: number): Promise<void>;
  startReplay(runId: UUIDv7): Promise<void>;
  stepReplayForward(): void;
  stepReplayBackward(): void;
  seekReplay(position: number): void;
  setReplaySpeed(speed: number): void;
  toggleAutoPlay(): void;
  stopReplay(): void;
  clearSelection(): void;
}

export function createObservabilityStore(deps: ObservabilityStoreDeps): StoreApi<ObservabilityStoreState> {
  const serviceDeps = {
    runRepo: deps.runRepo,
    runStepRepo: deps.runStepRepo,
    eventLogRepo: deps.eventLogRepo,
  };

  return createStore<ObservabilityStoreState>((set, get) => ({
    runs: [],
    runsLoading: false,
    selectedRun: null,
    selectedRunLoading: false,
    selectedStep: null,
    replayTimeline: null,
    replayPosition: 0,
    isReplaying: false,
    replaySpeed: 1,
    error: null,

    async loadRunHistory(sessionId?: UUIDv7) {
      set({ runsLoading: true, error: null });
      try {
        const runs = await getRunHistory(serviceDeps, sessionId);
        set({ runs, runsLoading: false });
      } catch (err) {
        set({ runsLoading: false, error: (err as Error).message });
      }
    },

    async loadRunDetail(runId: UUIDv7) {
      set({
        selectedRunLoading: true,
        selectedStep: null,
        replayTimeline: null,
        replayPosition: 0,
        isReplaying: false,
        error: null,
      });
      try {
        const detail = await getRunDetail(serviceDeps, runId);
        set({ selectedRun: detail, selectedRunLoading: false });
      } catch (err) {
        set({ selectedRunLoading: false, error: (err as Error).message });
      }
    },

    async loadStepDetail(runId: UUIDv7, stepNumber: number) {
      set({ error: null });
      try {
        const detail = await getStepDetail(serviceDeps, runId, stepNumber);
        set({ selectedStep: detail });
      } catch (err) {
        set({ error: (err as Error).message });
      }
    },

    async startReplay(runId: UUIDv7) {
      set({ error: null });
      try {
        const events = await getRunEvents(serviceDeps, runId);
        const timeline = buildReplayTimeline(events, runId);
        set({ replayTimeline: timeline, replayPosition: 0, isReplaying: false });
      } catch (err) {
        set({ error: (err as Error).message });
      }
    },

    stepReplayForward() {
      const { replayTimeline, replayPosition } = get();
      if (!replayTimeline) return;
      const maxPos = replayTimeline.eventCount - 1;
      set({ replayPosition: Math.min(replayPosition + 1, maxPos) });
    },

    stepReplayBackward() {
      const { replayTimeline, replayPosition } = get();
      if (!replayTimeline) return;
      set({ replayPosition: Math.max(replayPosition - 1, 0) });
    },

    seekReplay(position: number) {
      const { replayTimeline } = get();
      if (!replayTimeline) return;
      const clamped = Math.max(0, Math.min(position, replayTimeline.eventCount - 1));
      set({ replayPosition: clamped });
    },

    setReplaySpeed(speed: number) {
      set({ replaySpeed: speed });
    },

    toggleAutoPlay() {
      set((state) => ({ isReplaying: !state.isReplaying }));
    },

    stopReplay() {
      set({ replayTimeline: null, replayPosition: 0, isReplaying: false });
    },

    clearSelection() {
      set({
        selectedRun: null,
        selectedStep: null,
        replayTimeline: null,
        replayPosition: 0,
        isReplaying: false,
      });
    },
  }));
}
