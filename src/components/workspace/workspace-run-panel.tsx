'use client';

import type { WorkspaceRun } from '@/types/workspace-run';
import { RunStatusBadge } from './run-status-badge';

export function WorkspaceRunPanel({ run }: { run: WorkspaceRun }) {
  return (
    <div data-testid="workspace-run-panel" className="rounded-lg border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Active Run</h2>
        <RunStatusBadge status={run.status} />
      </div>

      {run.currentStep && (
        <p className="text-xs text-muted-foreground">Step: {run.currentStep}</p>
      )}

      {run.progress.percent !== null && (
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${Math.min(100, Math.max(0, run.progress.percent * 100))}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {Math.round(run.progress.percent * 100)}%
            {run.progress.message && ` — ${run.progress.message}`}
          </p>
        </div>
      )}

      {run.progress.percent === null && run.progress.message && (
        <p className="text-xs text-muted-foreground">{run.progress.message}</p>
      )}

      {run.waitingFor.kind !== 'none' && (
        <div className="rounded-md border border-amber-300 bg-amber-100 dark:border-amber-700 dark:bg-amber-900 p-2 text-xs text-amber-900 dark:text-amber-100">
          Waiting for: {run.waitingFor.kind.replace(/_/g, ' ')}
          {run.waitingFor.prompt && <span className="block mt-1">{run.waitingFor.prompt}</span>}
        </div>
      )}

      {run.status === 'failed' && (
        <div className="rounded-md border border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-900/50 p-2 text-xs text-red-800 dark:text-red-200">
          <span className="font-medium">Error:</span> {run.recovery.lastRecoveryError ?? 'The run failed unexpectedly. You can retry or start a new run.'}
        </div>
      )}
    </div>
  );
}
