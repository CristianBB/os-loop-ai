'use client';

import type { WorkspaceRun } from '@/types/workspace-run';
import { isValidTransition } from '@/lib/workspace-run/workspace-run-state-machine';

interface WorkspaceRunControlsProps {
  run: WorkspaceRun;
  onPause: () => void;
  onCancel: () => void;
  onContinue: () => void;
  onRetry: () => void;
}

export function WorkspaceRunControls({ run, onPause, onCancel, onContinue, onRetry }: WorkspaceRunControlsProps) {
  const canPause = isValidTransition(run.status, 'paused');
  const canCancel = isValidTransition(run.status, 'cancelled');
  const canContinue = isValidTransition(run.status, 'running');
  const canRetry = run.status === 'failed' || run.status === 'cancelled';

  return (
    <div data-testid="workspace-run-controls" className="flex items-center gap-2">
      {canContinue && (
        <button
          data-testid="btn-continue"
          onClick={onContinue}
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Continue
        </button>
      )}

      {canPause && (
        <button
          data-testid="btn-pause"
          onClick={onPause}
          className="rounded-md bg-yellow-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-yellow-700 transition-colors"
        >
          Pause
        </button>
      )}

      {canRetry && (
        <button
          data-testid="btn-retry"
          onClick={onRetry}
          className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 transition-colors"
        >
          Retry
        </button>
      )}

      {canCancel && (
        <button
          data-testid="btn-cancel"
          onClick={onCancel}
          className="rounded-md border border-destructive px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive hover:text-destructive-foreground transition-colors"
        >
          Cancel
        </button>
      )}
    </div>
  );
}
