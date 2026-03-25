'use client';

import { useEffect } from 'react';
import { useObservabilityStore, useObservabilityStoreApi } from '@/stores/observability-store-context';
import { RunHistoryList } from './run-history-list';
import { RunDetailView } from './run-detail-view';
import { StepDetailView } from './step-detail-view';
import { ReplayViewer } from './replay-viewer';
import { cn } from '@/lib/ui/cn';

export function HistoryView({ className }: { className?: string }) {
  const storeApi = useObservabilityStoreApi();
  const replayTimeline = useObservabilityStore((s) => s.replayTimeline);
  const selectedStep = useObservabilityStore((s) => s.selectedStep);
  const selectedRun = useObservabilityStore((s) => s.selectedRun);

  useEffect(() => {
    void storeApi.getState().loadRunHistory();
  }, [storeApi]);

  return (
    <div className={cn('flex h-full', className)}>
      {/* Left Panel: Run History */}
      <div className="w-80 flex-shrink-0 border-r border-border overflow-y-auto">
        <div className="border-b border-border px-4 py-3">
          <h1 className="text-sm font-semibold">Run History</h1>
        </div>
        <RunHistoryList />
      </div>

      {/* Right Panel: Detail / Replay */}
      <div className="flex-1 overflow-hidden">
        {replayTimeline ? (
          <ReplayViewer className="h-full" />
        ) : selectedStep ? (
          <StepDetailView className="h-full" />
        ) : selectedRun ? (
          <RunDetailView className="h-full" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Select a run to view details
          </div>
        )}
      </div>
    </div>
  );
}
