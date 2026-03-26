'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSchedulerStore } from '@/stores/scheduler-store-context';
import { cn } from '@/lib/ui/cn';
import type { ScheduledTask, ScheduledRunStatus } from '@/types';

const RUN_STATUS_COLORS: Record<ScheduledRunStatus, string> = {
  pending: 'bg-yellow-500/10 text-yellow-600',
  running: 'bg-blue-500/10 text-blue-600',
  completed: 'bg-green-500/10 text-green-600',
  failed: 'bg-red-500/10 text-red-600',
};

const EXECUTION_MODE_COLORS: Record<string, string> = {
  local: 'bg-gray-500/10 text-gray-600',
  local_extension: 'bg-purple-500/10 text-purple-600',
};

function formatSchedule(task: ScheduledTask): string {
  const { schedule } = task;
  switch (schedule.type) {
    case 'interval': {
      if (!schedule.intervalMs) return 'Interval (not set)';
      const seconds = Math.floor(schedule.intervalMs / 1000);
      if (seconds < 60) return `Every ${seconds}s`;
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return `Every ${minutes}m`;
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      if (remainingMinutes === 0) return `Every ${hours}h`;
      return `Every ${hours}h ${remainingMinutes}m`;
    }
    case 'cron':
      return schedule.cronExpression ? `Cron: ${schedule.cronExpression}` : 'Cron (not set)';
    case 'once':
      return schedule.scheduledAt
        ? `Once at ${new Date(schedule.scheduledAt).toLocaleString()}`
        : 'Once (not scheduled)';
    default:
      return 'Unknown schedule';
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '\u2014';
  return new Date(iso).toLocaleString();
}

export function SchedulerSection() {
  const tasks = useSchedulerStore((s) => s.tasks);
  const selectedTaskId = useSchedulerStore((s) => s.selectedTaskId);
  const runsForSelectedTask = useSchedulerStore((s) => s.runsForSelectedTask);
  const loading = useSchedulerStore((s) => s.loading);
  const error = useSchedulerStore((s) => s.error);
  const loadTasks = useSchedulerStore((s) => s.loadTasks);
  const loadRunsForTask = useSchedulerStore((s) => s.loadRunsForTask);
  const toggleEnabled = useSchedulerStore((s) => s.toggleEnabled);
  const deleteTask = useSchedulerStore((s) => s.deleteTask);
  const selectTask = useSchedulerStore((s) => s.selectTask);

  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleToggleExpand = useCallback(
    (taskId: string) => {
      if (expandedTaskId === taskId) {
        setExpandedTaskId(null);
        selectTask(null);
      } else {
        setExpandedTaskId(taskId);
        selectTask(taskId);
        void loadRunsForTask(taskId);
      }
    },
    [expandedTaskId, selectTask, loadRunsForTask],
  );

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading scheduled tasks...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Scheduler</h3>
        <p className="text-xs text-muted-foreground mt-1">
          View and manage scheduled tasks. Toggle tasks on/off and inspect recent run history.
        </p>
      </div>

      {error && (
        <div className="text-xs text-destructive bg-destructive/10 rounded-md p-3">{error}</div>
      )}

      {tasks.length === 0 ? (
        <div className="text-sm text-muted-foreground text-center py-8">
          No scheduled tasks. Tasks are created by skills or agent workflows.
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const isExpanded = expandedTaskId === task.id;

            return (
              <div
                key={task.id}
                className="border border-border rounded-lg p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div
                    className="flex items-center gap-3 cursor-pointer"
                    onClick={() => handleToggleExpand(task.id)}
                  >
                    <span className="text-sm font-medium text-foreground">{task.name}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded text-[10px] font-medium',
                        EXECUTION_MODE_COLORS[task.executionMode] ??
                          'bg-muted text-muted-foreground',
                      )}
                    >
                      {task.executionMode}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {isExpanded ? '\u25B2' : '\u25BC'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => void toggleEnabled(task.id)}
                      className={cn(
                        'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                        task.enabled ? 'bg-primary' : 'bg-gray-300',
                      )}
                      aria-label={task.enabled ? 'Disable task' : 'Enable task'}
                    >
                      <span
                        className={cn(
                          'inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform',
                          task.enabled ? 'translate-x-4.5' : 'translate-x-0.5',
                        )}
                      />
                    </button>
                    <button
                      onClick={() => void deleteTask(task.id)}
                      className="px-2 py-1 text-xs font-medium text-destructive border border-destructive/30 rounded-md hover:bg-destructive/10"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground space-y-0.5">
                  {task.description && (
                    <p>{task.description}</p>
                  )}
                  <p>{formatSchedule(task)}</p>
                  <p>
                    Next run: {formatDateTime(task.nextRunAt)}
                    <span className="mx-2">&middot;</span>
                    Last run: {task.lastRunId ? 'Available' : '\u2014'}
                  </p>
                </div>

                {/* Expanded runs section */}
                {isExpanded && (
                  <div className="pt-2 border-t border-border mt-2 space-y-2">
                    <h5 className="text-xs font-semibold text-foreground">Recent Runs</h5>
                    {selectedTaskId === task.id && runsForSelectedTask.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No runs recorded for this task.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto">
                        {runsForSelectedTask.map((run) => (
                          <div
                            key={run.id}
                            className="flex items-center gap-3 px-3 py-2 bg-muted/30 rounded-md text-xs"
                          >
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap',
                                RUN_STATUS_COLORS[run.status],
                              )}
                            >
                              {run.status}
                            </span>
                            <span className="text-muted-foreground whitespace-nowrap">
                              Started: {formatDateTime(run.startedAt)}
                            </span>
                            {run.completedAt && (
                              <span className="text-muted-foreground whitespace-nowrap">
                                Completed: {formatDateTime(run.completedAt)}
                              </span>
                            )}
                            {run.retryCount > 0 && (
                              <span className="text-muted-foreground whitespace-nowrap">
                                Retries: {run.retryCount}
                              </span>
                            )}
                            {run.error && (
                              <span className="text-destructive truncate max-w-48">
                                {run.error}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
