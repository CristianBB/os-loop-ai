'use client';

import { useSchedulerStore } from '@/stores/scheduler-store-context';
import { ScheduledRunRow } from './scheduled-run-row';

export function ScheduledRunList() {
  const runs = useSchedulerStore((s) => s.runsForSelectedTask);

  if (runs.length === 0) {
    return (
      <div className="text-center py-6 text-gray-500 text-sm">
        No runs yet
      </div>
    );
  }

  return (
    <div className="border rounded-lg divide-y divide-gray-100">
      {runs.map((run) => (
        <ScheduledRunRow key={run.id} run={run} />
      ))}
    </div>
  );
}
