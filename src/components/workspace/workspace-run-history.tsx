'use client';

import type { WorkspaceRun } from '@/types/workspace-run';
import { isTerminalStatus } from '@/lib/workspace-run/workspace-run-state-machine';
import { RunStatusBadge } from './run-status-badge';

export function WorkspaceRunHistory({ runs }: { runs: WorkspaceRun[] }) {
  const terminalRuns = runs.filter((r) => isTerminalStatus(r.status));

  if (terminalRuns.length === 0) return null;

  return (
    <div data-testid="workspace-run-history" className="space-y-3">
      <h2 className="text-sm font-medium">Run History</h2>
      <div className="space-y-2">
        {terminalRuns.map((run) => (
          <div key={run.id} className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <RunStatusBadge status={run.status} />
              {run.currentPhase && <span className="text-muted-foreground">Phase: {run.currentPhase}</span>}
            </div>
            <div className="text-muted-foreground">
              {run.completedAt ? new Date(run.completedAt).toLocaleString() : '—'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
