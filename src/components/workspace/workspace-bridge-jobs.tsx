'use client';

import type { BridgeJobRef } from '@/types/workspace-run';

const JOB_STATUS_STYLES: Record<string, string> = {
  queued: 'text-blue-700 dark:text-blue-300',
  running: 'text-green-700 dark:text-green-300',
  completed: 'text-green-700 dark:text-green-300',
  failed: 'text-red-700 dark:text-red-300',
  terminated: 'text-gray-700 dark:text-gray-300',
  recovering: 'text-orange-700 dark:text-orange-300',
  unknown: 'text-gray-500',
};

export function WorkspaceBridgeJobs({ jobs }: { jobs: BridgeJobRef[] }) {
  if (jobs.length === 0) return null;

  return (
    <div data-testid="workspace-bridge-jobs" className="space-y-3">
      <h2 className="text-sm font-medium">Bridge Jobs</h2>
      <div className="space-y-2">
        {jobs.map((job) => (
          <div key={job.id} className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono truncate">{job.summary.command}</span>
              <span className="text-muted-foreground">({job.kind})</span>
            </div>
            <span className={`font-medium ${JOB_STATUS_STYLES[job.status] ?? ''}`}>
              {job.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
