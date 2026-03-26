'use client';

import { useState } from 'react';
import type { ScheduledTask, ScheduleType, MissedRunPolicy, IsoDateString } from '@/types';
import { useSchedulerStore } from '@/stores/scheduler-store-context';
import type { CreateTaskInput } from '@/lib/scheduler/core/scheduler-service';

interface ScheduledTaskFormProps {
  onClose: () => void;
  editTask?: ScheduledTask;
}

export function ScheduledTaskForm({ onClose, editTask }: ScheduledTaskFormProps) {
  const createTask = useSchedulerStore((s) => s.createTask);
  const updateTask = useSchedulerStore((s) => s.updateTask);

  const [name, setName] = useState(editTask?.name ?? '');
  const [description, setDescription] = useState(editTask?.description ?? '');
  const [scheduleType, setScheduleType] = useState<ScheduleType>(editTask?.schedule.type ?? 'interval');
  const [intervalMinutes, setIntervalMinutes] = useState(
    editTask?.schedule.intervalMs ? String(editTask.schedule.intervalMs / 60_000) : '60',
  );
  const [cronExpression, setCronExpression] = useState(editTask?.schedule.cronExpression ?? '');
  const [scheduledAt, setScheduledAt] = useState(editTask?.schedule.scheduledAt ?? '');
  const [missedRunPolicy, setMissedRunPolicy] = useState<MissedRunPolicy>(editTask?.missedRunPolicy ?? 'skip');
  const [retryEnabled, setRetryEnabled] = useState(!!editTask?.retryPolicy);
  const [maxRetries, setMaxRetries] = useState(String(editTask?.retryPolicy?.maxRetries ?? 3));
  const [backoffType, setBackoffType] = useState<'fixed' | 'exponential'>(editTask?.retryPolicy?.backoffType ?? 'exponential');
  const [baseDelayMs, setBaseDelayMs] = useState(String(editTask?.retryPolicy?.baseDelayMs ?? 5000));
  const [maxDelayMs, setMaxDelayMs] = useState(String(editTask?.retryPolicy?.maxDelayMs ?? 60000));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const schedule = {
      type: scheduleType,
      intervalMs: scheduleType === 'interval' ? Number(intervalMinutes) * 60_000 : null,
      cronExpression: scheduleType === 'cron' ? cronExpression : null,
      scheduledAt: scheduleType === 'once' ? (scheduledAt as IsoDateString) : null,
    };

    const retryPolicy = retryEnabled
      ? {
          maxRetries: Number(maxRetries),
          backoffType,
          baseDelayMs: Number(baseDelayMs),
          maxDelayMs: Number(maxDelayMs),
        }
      : null;

    if (editTask) {
      await updateTask(editTask.id, {
        name,
        description,
        schedule,
        missedRunPolicy,
        retryPolicy,
      });
    } else {
      const input: CreateTaskInput = {
        name,
        description,
        schedule,
        missedRunPolicy,
        retryPolicy,
      };
      await createTask(input);
    }

    onClose();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="task-name" className="block text-sm font-medium text-gray-700">Name</label>
        <input
          id="task-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label htmlFor="task-description" className="block text-sm font-medium text-gray-700">Description</label>
        <textarea
          id="task-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label htmlFor="schedule-type" className="block text-sm font-medium text-gray-700">Schedule type</label>
        <select
          id="schedule-type"
          value={scheduleType}
          onChange={(e) => setScheduleType(e.target.value as ScheduleType)}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="interval">Interval</option>
          <option value="cron">Cron</option>
          <option value="once">Once</option>
        </select>
      </div>

      {scheduleType === 'interval' && (
        <div>
          <label htmlFor="interval-minutes" className="block text-sm font-medium text-gray-700">Interval (minutes)</label>
          <input
            id="interval-minutes"
            type="number"
            min="1"
            value={intervalMinutes}
            onChange={(e) => setIntervalMinutes(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </div>
      )}

      {scheduleType === 'cron' && (
        <div>
          <label htmlFor="cron-expression" className="block text-sm font-medium text-gray-700">Cron expression</label>
          <input
            id="cron-expression"
            type="text"
            value={cronExpression}
            onChange={(e) => setCronExpression(e.target.value)}
            placeholder="0 12 * * *"
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </div>
      )}

      {scheduleType === 'once' && (
        <div>
          <label htmlFor="scheduled-at" className="block text-sm font-medium text-gray-700">Scheduled at</label>
          <input
            id="scheduled-at"
            type="datetime-local"
            value={scheduledAt ? scheduledAt.slice(0, 16) : ''}
            onChange={(e) => setScheduledAt(e.target.value ? new Date(e.target.value).toISOString() : '')}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
        </div>
      )}

      <div>
        <label htmlFor="missed-run-policy" className="block text-sm font-medium text-gray-700">Missed run policy</label>
        <select
          id="missed-run-policy"
          value={missedRunPolicy}
          onChange={(e) => setMissedRunPolicy(e.target.value as MissedRunPolicy)}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="skip">Skip</option>
          <option value="replay">Replay (run once)</option>
          <option value="catch_up">Catch up (run all missed)</option>
        </select>
      </div>

      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <input
            type="checkbox"
            checked={retryEnabled}
            onChange={(e) => setRetryEnabled(e.target.checked)}
            className="rounded"
          />
          Enable retry policy
        </label>
      </div>

      {retryEnabled && (
        <div className="space-y-3 pl-4 border-l-2 border-gray-200">
          <div>
            <label htmlFor="max-retries" className="block text-sm font-medium text-gray-700">Max retries</label>
            <input
              id="max-retries"
              type="number"
              min="1"
              max="10"
              value={maxRetries}
              onChange={(e) => setMaxRetries(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="backoff-type" className="block text-sm font-medium text-gray-700">Backoff type</label>
            <select
              id="backoff-type"
              value={backoffType}
              onChange={(e) => setBackoffType(e.target.value as 'fixed' | 'exponential')}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="fixed">Fixed</option>
              <option value="exponential">Exponential</option>
            </select>
          </div>
          <div>
            <label htmlFor="base-delay" className="block text-sm font-medium text-gray-700">Base delay (ms)</label>
            <input
              id="base-delay"
              type="number"
              min="100"
              value={baseDelayMs}
              onChange={(e) => setBaseDelayMs(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="max-delay" className="block text-sm font-medium text-gray-700">Max delay (ms)</label>
            <input
              id="max-delay"
              type="number"
              min="100"
              value={maxDelayMs}
              onChange={(e) => setMaxDelayMs(e.target.value)}
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          {editTask ? 'Save' : 'Create'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
