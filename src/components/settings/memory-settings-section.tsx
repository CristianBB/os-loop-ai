'use client';

import { useState, useEffect } from 'react';
import { useSettingsStore } from '@/stores/settings-store-context';

export function MemorySettingsSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateMemoryRetrievalLimits = useSettingsStore((s) => s.updateMemoryRetrievalLimits);
  const validationErrors = useSettingsStore((s) => s.validationErrors);

  const [maxResults, setMaxResults] = useState(10);
  const [minRelevanceScore, setMinRelevanceScore] = useState(0.5);

  useEffect(() => {
    if (settings) {
      setMaxResults(settings.memoryRetrievalLimits.maxResults);
      setMinRelevanceScore(settings.memoryRetrievalLimits.minRelevanceScore);
    }
  }, [settings]);

  const handleSave = () => {
    void updateMemoryRetrievalLimits({ maxResults, minRelevanceScore });
  };

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="max-results" className="block text-sm font-medium text-foreground">
          Max results
        </label>
        <input
          id="max-results"
          type="number"
          min={1}
          value={maxResults}
          onChange={(e) => setMaxResults(Number(e.target.value))}
          className="mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>

      <div>
        <label htmlFor="min-relevance-score" className="block text-sm font-medium text-foreground">
          Min relevance score
        </label>
        <input
          id="min-relevance-score"
          type="number"
          min={0}
          max={1}
          step={0.05}
          value={minRelevanceScore}
          onChange={(e) => setMinRelevanceScore(Number(e.target.value))}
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
