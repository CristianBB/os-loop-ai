'use client';

import { useObservabilityStore, useObservabilityStoreApi } from '@/stores/observability-store-context';
import { cn } from '@/lib/ui/cn';

const STATUS_COLORS: Record<string, string> = {
  completed: 'bg-green-500',
  failed: 'bg-red-500',
  running: 'bg-blue-500',
  paused: 'bg-yellow-500',
};

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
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

export function RunHistoryList({ className }: { className?: string }) {
  const runs = useObservabilityStore((s) => s.runs);
  const storeApi = useObservabilityStoreApi();

  if (runs.length === 0) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-2 p-8 text-muted-foreground', className)}>
        <ClockIcon className="h-8 w-8 opacity-50" />
        <span className="text-sm">No runs yet</span>
      </div>
    );
  }

  return (
    <div className={cn('divide-y divide-border', className)}>
      {runs.map((entry) => (
        <button
          key={entry.run.id}
          data-testid={`run-row-${entry.run.id}`}
          onClick={() => void storeApi.getState().loadRunDetail(entry.run.id)}
          className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent"
        >
          <span
            className={cn(
              'inline-block h-2 w-2 flex-shrink-0 rounded-full',
              STATUS_COLORS[entry.run.status] ?? 'bg-gray-400',
            )}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium">{entry.run.status}</span>
              <span className="text-xs text-muted-foreground">{entry.run.trigger}</span>
            </div>
            <div className="text-xs text-muted-foreground">
              {formatRelativeTime(entry.run.startedAt)}
              {' \u00B7 '}
              {formatDuration(entry.run.startedAt, entry.run.completedAt)}
              {' \u00B7 '}
              {entry.stepCount} steps
              {' \u00B7 '}
              {entry.eventCount} events
            </div>
          </div>

          <ChevronRightIcon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
        </button>
      ))}
    </div>
  );
}

// ─── Icons ───

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function ChevronRightIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
