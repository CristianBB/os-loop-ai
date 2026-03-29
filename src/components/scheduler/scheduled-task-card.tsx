'use client';

import type { ScheduledTask } from '@/types';

interface ScheduledTaskCardProps {
  task: ScheduledTask;
  selected: boolean;
  onSelect: (id: string) => void;
}

function formatSchedule(task: ScheduledTask): string {
  const { schedule } = task;
  switch (schedule.type) {
    case 'interval': {
      if (!schedule.intervalMs) return 'interval (not set)';
      const minutes = Math.round(schedule.intervalMs / 60_000);
      if (minutes < 60) return `every ${minutes}m`;
      const hours = Math.round(minutes / 60);
      if (hours < 24) return `every ${hours}h`;
      const days = Math.round(hours / 24);
      return `every ${days}d`;
    }
    case 'cron':
      return schedule.cronExpression ?? 'cron (not set)';
    case 'once':
      return schedule.scheduledAt ? `once at ${schedule.scheduledAt.slice(0, 16)}` : 'once (not set)';
  }
}

export function ScheduledTaskCard({ task, selected, onSelect }: ScheduledTaskCardProps) {
  const isPaused = !task.enabled;

  return (
    <div
      role="button"
      tabIndex={0}
      data-testid={`task-card-${task.id}`}
      onClick={() => onSelect(task.id)}
      onKeyDown={(e) => { if (e.key === 'Enter') onSelect(task.id); }}
      className={`rounded-lg border p-4 cursor-pointer transition-colors ${
        selected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
      } ${isPaused ? 'opacity-60' : ''}`}
    >
      <div className="flex items-center justify-between mb-2">
        <h3 className={`font-medium ${isPaused ? 'text-muted-foreground' : 'text-foreground'}`}>
          {task.name}
        </h3>
        <div className="flex items-center gap-2">
          {isPaused && (
            <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
              Paused
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
            {task.missedRunPolicy}
          </span>
          {task.retryPolicy && (
            <span className="inline-flex items-center rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700">
              Retry: {task.retryPolicy.maxRetries}x
            </span>
          )}
        </div>
      </div>

      <p className="text-sm text-gray-500 mb-2">{formatSchedule(task)}</p>

      {task.enabled && task.nextRunAt && (
        <p className="text-xs text-gray-400">
          Next: {new Date(task.nextRunAt).toISOString().slice(0, 19).replace('T', ' ')}
        </p>
      )}
    </div>
  );
}
