'use client';

import type { WorkspaceRunStatus } from '@/types/workspace-run';

const STATUS_CONFIG: Record<WorkspaceRunStatus, { label: string; className: string; pulse?: boolean }> = {
  queued: { label: 'Queued', className: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' },
  running: { label: 'Running', className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200', pulse: true },
  waiting_user_input: { label: 'Waiting Input', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200' },
  waiting_approval: { label: 'Waiting Approval', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200' },
  waiting_bridge_job: { label: 'Waiting Bridge', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200' },
  paused: { label: 'Paused', className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' },
  completed: { label: 'Completed', className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' },
  failed: { label: 'Failed', className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' },
  cancelled: { label: 'Cancelled', className: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200' },
  recovering: { label: 'Recovering', className: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200' },
};

export function RunStatusBadge({ status }: { status: WorkspaceRunStatus }) {
  const config = STATUS_CONFIG[status];

  return (
    <span
      data-testid="run-status-badge"
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${config.className}`}
    >
      {config.pulse && (
        <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
      )}
      {config.label}
    </span>
  );
}
