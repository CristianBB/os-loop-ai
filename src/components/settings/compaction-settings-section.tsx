'use client';

import { useState, useEffect } from 'react';
import { useSettingsStore } from '@/stores/settings-store-context';

export function CompactionSettingsSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateCompactionThresholds = useSettingsStore((s) => s.updateCompactionThresholds);
  const validationErrors = useSettingsStore((s) => s.validationErrors);

  const [maxTurns, setMaxTurns] = useState(50);
  const [maxTokenBudget, setMaxTokenBudget] = useState(8000);
  const [preserveRecentTurns, setPreserveRecentTurns] = useState(10);

  useEffect(() => {
    if (settings) {
      setMaxTurns(settings.compactionThresholds.maxTurns);
      setMaxTokenBudget(settings.compactionThresholds.maxTokenBudget);
      setPreserveRecentTurns(settings.compactionThresholds.preserveRecentTurns);
    }
  }, [settings]);

  const handleSave = () => {
    void updateCompactionThresholds({ maxTurns, maxTokenBudget, preserveRecentTurns });
  };

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="max-turns" className="block text-sm font-medium text-foreground">
          Max turns
        </label>
        <input
          id="max-turns"
          type="number"
          min={1}
          value={maxTurns}
          onChange={(e) => setMaxTurns(Number(e.target.value))}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>

      <div>
        <label htmlFor="max-token-budget" className="block text-sm font-medium text-foreground">
          Max token budget
        </label>
        <input
          id="max-token-budget"
          type="number"
          min={1}
          value={maxTokenBudget}
          onChange={(e) => setMaxTokenBudget(Number(e.target.value))}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>

      <div>
        <label htmlFor="preserve-recent-turns" className="block text-sm font-medium text-foreground">
          Preserve recent turns
        </label>
        <input
          id="preserve-recent-turns"
          type="number"
          min={0}
          value={preserveRecentTurns}
          onChange={(e) => setPreserveRecentTurns(Number(e.target.value))}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>

      <button
        type="button"
        onClick={handleSave}
        className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        Save
      </button>

      {validationErrors.length > 0 && (
        <div className="rounded-md bg-destructive/10 p-3" role="alert">
          {validationErrors.map((err, i) => (
            <p key={i} className="text-sm text-destructive">
              {err}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
