'use client';

import type { ScheduledRun } from '@/types';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  running: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
};

interface ScheduledRunRowProps {
  run: ScheduledRun;
}

export function ScheduledRunRow({ run }: ScheduledRunRowProps) {
  const statusStyle = STATUS_STYLES[run.status] ?? 'bg-gray-100 text-gray-800';

  return (
    <div className="flex items-center justify-between py-3 px-4 border-b border-gray-100 last:border-0">
      <div className="flex items-center gap-3">
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusStyle}`}>
          {run.status}
        </span>
        {run.startedAt && (
          <span className="text-xs text-gray-500">
            {new Date(run.startedAt).toISOString().slice(0, 19).replace('T', ' ')}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        {run.retryCount > 0 && (
          <span className="text-xs text-orange-600">
            Retry: {run.retryCount}
          </span>
        )}
        {run.error && (
          <span className="text-xs text-red-600 max-w-xs truncate" title={run.error}>
            {run.error}
          </span>
        )}
      </div>
    </div>
  );
}
