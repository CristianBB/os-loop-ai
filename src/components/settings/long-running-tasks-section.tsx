'use client';

import { useEffect } from 'react';
import { useWakeLockStore } from '@/stores/wake-lock-store-context';
import { cn } from '@/lib/ui/cn';
import type { WakeLockPreference } from '@/types';

const PREFERENCE_OPTIONS: Array<{ value: WakeLockPreference; label: string; description: string }> = [
  {
    value: 'ask_every_time',
    label: 'Ask every time',
    description: 'The agent will ask for permission before acquiring a wake lock for each run.',
  },
  {
    value: 'allow_agent',
    label: 'Allow agent to decide',
    description: 'The agent can acquire wake locks automatically when it determines a task needs extended execution.',
  },
  {
    value: 'never',
    label: 'Never allow',
    description: 'Wake locks are always disabled. Long-running tasks may be interrupted by system sleep.',
  },
];

export function LongRunningTasksSection() {
  const active = useWakeLockStore((s) => s.active);
  const activeRunId = useWakeLockStore((s) => s.activeRunId);
  const preference = useWakeLockStore((s) => s.preference);
  const loading = useWakeLockStore((s) => s.loading);
  const loadState = useWakeLockStore((s) => s.loadState);
  const updatePreference = useWakeLockStore((s) => s.updatePreference);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading wake lock state...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Long-Running Tasks</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Control wake lock behavior to keep the system active during long-running agent tasks.
        </p>
      </div>

      {/* Current Status */}
      <div className="border border-border rounded-lg p-4">
        <div className="flex items-center gap-3">
          <span
            className={cn('h-2.5 w-2.5 rounded-full', active ? 'bg-green-500' : 'bg-gray-400')}
          />
          <div>
            <span className="text-sm font-medium text-foreground">
              {active ? 'Wake Lock Active' : 'Wake Lock Inactive'}
            </span>
            {active && activeRunId && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Held by run <span className="font-mono">{activeRunId}</span>
              </p>
            )}
            {!active && (
              <p className="text-xs text-muted-foreground mt-0.5">
                No active wake lock. The system may sleep during idle periods.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Preference Selector */}
      <div className="border border-border rounded-lg p-4 space-y-4">
        <h4 className="text-xs font-semibold text-foreground">Wake Lock Preference</h4>
        <div className="space-y-3">
          {PREFERENCE_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex items-start gap-3 p-3 rounded-md cursor-pointer border',
                preference === option.value
                  ? 'border-primary bg-primary/5'
                  : 'border-transparent hover:bg-muted/50',
              )}
            >
              <input
                type="radio"
                name="wake-lock-preference"
                value={option.value}
                checked={preference === option.value}
                onChange={() => void updatePreference(option.value)}
                className="mt-0.5"
              />
              <div>
                <span className="text-sm font-medium text-foreground">{option.label}</span>
                <p className="text-xs text-muted-foreground mt-0.5">{option.description}</p>
              </div>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
