'use client';

import { useEffect } from 'react';
import { useObservabilityStoreApi } from '@/stores/observability-store-context';

const MAX_INTERVAL_MS = 1000;
const MIN_INTERVAL_MS = 50;

export function useReplay(): void {
  const storeApi = useObservabilityStoreApi();

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = storeApi.subscribe((state, prevState) => {
      const wasPlaying = prevState.isReplaying;
      const isPlaying = state.isReplaying;

      if (isPlaying && !wasPlaying) {
        scheduleNext();
      }

      if (!isPlaying && wasPlaying && timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    });

    function scheduleNext() {
      const { replayTimeline, replayPosition, replaySpeed, isReplaying } = storeApi.getState();
      if (!isReplaying || !replayTimeline) return;

      const events = replayTimeline.events;
      if (replayPosition >= events.length - 1) {
        storeApi.setState({ isReplaying: false });
        return;
      }

      // Compute delay from gap between current and next event
      const currentTs = new Date(events[replayPosition].timestamp).getTime();
      const nextTs = new Date(events[replayPosition + 1].timestamp).getTime();
      const gap = nextTs - currentTs;
      const delay = Math.max(MIN_INTERVAL_MS, Math.min(gap / replaySpeed, MAX_INTERVAL_MS));

      timerId = setTimeout(() => {
        storeApi.getState().stepReplayForward();
        scheduleNext();
      }, delay);
    }

    // If already playing on mount, start scheduling
    if (storeApi.getState().isReplaying) {
      scheduleNext();
    }

    return () => {
      unsubscribe();
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, [storeApi]);
}
