'use client';

import { useSchedulerStore } from '@/stores/scheduler-store-context';
import { ScheduledTaskCard } from './scheduled-task-card';

export function ScheduledTaskList() {
  const tasks = useSchedulerStore((s) => s.tasks);
  const selectedTaskId = useSchedulerStore((s) => s.selectedTaskId);
  const selectTask = useSchedulerStore((s) => s.selectTask);

  if (tasks.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <p>No scheduled tasks</p>
        <p className="text-sm mt-1">Create a task to get started</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {tasks.map((task) => (
        <ScheduledTaskCard
          key={task.id}
          task={task}
          selected={selectedTaskId === task.id}
          onSelect={(id) => selectTask(id as Parameters<typeof selectTask>[0])}
        />
      ))}
    </div>
  );
}
