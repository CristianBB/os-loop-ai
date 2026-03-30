'use client';

import { useState } from 'react';
import { useCommandWhitelistStore } from '@/stores/command-whitelist-store-context';
import type { UUIDv7 } from '@/types';

export function CommandWhitelistSection() {
  const entries = useCommandWhitelistStore((s) => s.entries);
  const loading = useCommandWhitelistStore((s) => s.loading);
  const error = useCommandWhitelistStore((s) => s.error);
  const addCommand = useCommandWhitelistStore((s) => s.addCommand);
  const removeCommand = useCommandWhitelistStore((s) => s.removeCommand);

  const [newCommand, setNewCommand] = useState('');

  const handleAdd = async () => {
    const trimmed = newCommand.trim();
    if (!trimmed) return;
    await addCommand(trimmed, 'settings');
    setNewCommand('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleAdd();
    }
  };

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">Command Whitelist</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Whitelisted commands execute via the bridge without requiring approval.
          The whitelist applies to the base command regardless of arguments.
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          data-testid="whitelist-command-input"
          value={newCommand}
          onChange={(e) => setNewCommand(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g., ls, git, docker"
          className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground"
        />
        <button
          type="button"
          data-testid="whitelist-add-button"
          onClick={() => void handleAdd()}
          disabled={!newCommand.trim()}
          className="rounded-md border border-border bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          Add
        </button>
      </div>

      {loading && (
        <p className="text-xs text-muted-foreground">Loading...</p>
      )}

      {!loading && entries.length === 0 && (
        <p data-testid="whitelist-empty" className="text-xs text-muted-foreground">
          No commands whitelisted. All bridge commands require user approval.
        </p>
      )}

      {entries.length > 0 && (
        <ul data-testid="whitelist-entries" className="space-y-1">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center justify-between rounded-md border border-border px-3 py-1.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <code className="text-xs font-mono truncate">{entry.command}</code>
                <span className="text-[10px] text-muted-foreground">
                  ({entry.source === 'approval_card' ? 'from chat' : 'manual'})
                </span>
              </div>
              <button
                type="button"
                data-testid={`whitelist-remove-${entry.command}`}
                onClick={() => void removeCommand(entry.id as UUIDv7)}
                className="shrink-0 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
