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
        <div className="rounded-md bg-amber-50 dark:bg-amber-950 p-2 text-xs text-amber-800 dark:text-amber-200">
          Waiting for: {run.waitingFor.kind.replace(/_/g, ' ')}
          {run.waitingFor.prompt && <span className="block mt-1">{run.waitingFor.prompt}</span>}
        </div>
      )}
    </div>
  );
}
