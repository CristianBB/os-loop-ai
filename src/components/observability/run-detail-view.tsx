'use client';

import { useObservabilityStore, useObservabilityStoreApi } from '@/stores/observability-store-context';
import { cn } from '@/lib/ui/cn';

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString();
}

function formatDuration(startedAt: string, completedAt: string | null): string {
  if (!completedAt) return 'running';
  const ms = new Date(completedAt).getTime() - new Date(startedAt).getTime();
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${seconds % 60}s`;
}

const STATUS_COLORS: Record<string, string> = {
  completed: 'text-green-600 dark:text-green-400',
  failed: 'text-destructive',
  running: 'text-blue-600 dark:text-blue-400',
  paused: 'text-yellow-600 dark:text-yellow-400',
};

export function RunDetailView({ className }: { className?: string }) {
  const selectedRun = useObservabilityStore((s) => s.selectedRun);
  const storeApi = useObservabilityStoreApi();

  if (!selectedRun) return null;

  const { run, steps, eventCount } = selectedRun;

  return (
    <div className={cn('flex flex-col', className)}>
      {/* Header */}
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Run Detail</h2>
            <p className="text-xs text-muted-foreground">{run.id}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => void storeApi.getState().startReplay(run.id)}
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
              data-testid="replay-button"
            >
              Replay
            </button>
            <button
              onClick={() => storeApi.getState().clearSelection()}
              className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Metadata */}
      <div className="grid grid-cols-2 gap-3 border-b border-border px-4 py-3 text-sm">
        <div>
          <span className="text-xs text-muted-foreground">Status</span>
          <p className={cn('font-medium', STATUS_COLORS[run.status] ?? '')}>
            {run.status}
          </p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Trigger</span>
          <p className="font-medium">{run.trigger}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Started</span>
          <p>{formatTimestamp(run.startedAt)}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Duration</span>
          <p>{formatDuration(run.startedAt, run.completedAt)}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Decisions</span>
          <p>{run.decisionsExecuted}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Events</span>
          <p>{eventCount}</p>
        </div>
        {run.error && (
          <div className="col-span-2">
            <span className="text-xs text-muted-foreground">Error</span>
            <p className="text-destructive">{run.error}</p>
          </div>
        )}
      </div>

      {/* Steps */}
      <div className="flex-1 overflow-y-auto">
        <div className="px-4 py-2">
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">
            Steps ({steps.length})
          </h3>
        </div>
        <div className="divide-y divide-border">
          {steps.map((step) => (
            <button
              key={step.id}
              data-testid={`step-row-${step.stepNumber}`}
              onClick={() => void storeApi.getState().loadStepDetail(run.id, step.stepNumber)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent"
            >
              <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                {step.stepNumber}
              </span>
              <div className="min-w-0 flex-1">
                <span className="font-medium">{step.decision.type}</span>
              </div>
              <span className="text-xs text-muted-foreground">
                {formatDuration(step.startedAt, step.completedAt)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
