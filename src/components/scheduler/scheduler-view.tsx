'use client';

import { useState, useEffect } from 'react';
import { useSchedulerStore } from '@/stores/scheduler-store-context';
import { ScheduledTaskList } from './scheduled-task-list';
import { ScheduledTaskForm } from './scheduled-task-form';
import { ScheduledRunList } from './scheduled-run-list';

export function SchedulerView() {
  const tasks = useSchedulerStore((s) => s.tasks);
  const selectedTaskId = useSchedulerStore((s) => s.selectedTaskId);
  const loadRunsForTask = useSchedulerStore((s) => s.loadRunsForTask);
  const toggleEnabled = useSchedulerStore((s) => s.toggleEnabled);
  const deleteTask = useSchedulerStore((s) => s.deleteTask);
  const selectTask = useSchedulerStore((s) => s.selectTask);

  const loadTasks = useSchedulerStore((s) => s.loadTasks);
  const [showForm, setShowForm] = useState(false);
  const [editMode, setEditMode] = useState(false);

  const selectedTask = tasks.find((t) => t.id === selectedTaskId);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (selectedTaskId) {
      loadRunsForTask(selectedTaskId);
    }
  }, [selectedTaskId, loadRunsForTask]);

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground">Scheduler</h1>
        <button
          onClick={() => { setShowForm(true); setEditMode(false); selectTask(null); }}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          New Task
        </button>
      </div>

      {showForm && (
        <div className="mb-6 rounded-lg border border-gray-200 p-4">
          <h2 className="text-lg font-medium mb-4">
            {editMode && selectedTask ? 'Edit Task' : 'Create Task'}
          </h2>
          <ScheduledTaskForm
            onClose={() => { setShowForm(false); setEditMode(false); }}
            editTask={editMode ? selectedTask : undefined}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h2 className="text-lg font-medium text-foreground mb-3">Tasks</h2>
          <ScheduledTaskList />
        </div>

        {selectedTask && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-medium text-foreground">{selectedTask.name}</h2>
              <div className="flex gap-2">
                <button
                  onClick={() => toggleEnabled(selectedTask.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    selectedTask.enabled
                      ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                      : 'bg-green-100 text-green-700 hover:bg-green-200'
                  }`}
                >
                  {selectedTask.enabled ? 'Pause' : 'Resume'}
                </button>
                <button
                  onClick={() => { setEditMode(true); setShowForm(true); }}
                  className="rounded-md bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200"
                >
                  Edit
                </button>
                <button
                  onClick={() => deleteTask(selectedTask.id)}
                  className="rounded-md bg-red-100 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-200"
                >
                  Delete
                </button>
              </div>
            </div>

            <p className="text-sm text-gray-500 mb-4">{selectedTask.description}</p>

            <div className="mb-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
                Policy: {selectedTask.missedRunPolicy}
              </span>
              {selectedTask.retryPolicy && (
                <span className="inline-flex items-center rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700">
                  Retry: {selectedTask.retryPolicy.maxRetries}x ({selectedTask.retryPolicy.backoffType})
                </span>
              )}
              {selectedTask.nextRunAt && (
                <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                  Next: {new Date(selectedTask.nextRunAt).toISOString().slice(0, 19).replace('T', ' ')}
                </span>
              )}
            </div>

            <h3 className="text-sm font-medium text-gray-700 mb-2">Recent Runs</h3>
            <ScheduledRunList />
          </div>
        )}
      </div>
    </div>
  );
}
