'use client';

import { useState } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';

export function RepositorySourcesPanel({ className }: { className?: string }) {
  const sources = useSkillStore((s) => s.repositorySources);
  const loading = useSkillStore((s) => s.repositorySourcesLoading);
  const storeApi = useSkillStoreApi();

  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');

  const sorted = [...sources].sort((a, b) => a.priority - b.priority);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim() || !label.trim()) return;
    await storeApi.getState().addRepositorySource(url.trim(), label.trim());
    setUrl('');
    setLabel('');
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <h3 className="text-xs font-semibold">Repository Sources</h3>

      {loading && <p className="text-xs text-muted-foreground">Loading sources...</p>}

      {sorted.map((source) => (
        <div
          key={source.id}
          className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium text-sm">{source.label}</span>
              {source.isOfficial && (
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                  Official
                </span>
              )}
              {!source.enabled && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  Disabled
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{source.remoteUrl}</p>
          </div>

          {!source.isOfficial && (
            <div className="flex items-center gap-1">
              {source.enabled ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => storeApi.getState().disableRepositorySource(source.id)}
                >
                  Disable
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => storeApi.getState().enableRepositorySource(source.id)}
                >
                  Enable
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => storeApi.getState().removeRepositorySource(source.id)}
              >
                Remove
              </Button>
            </div>
          )}
        </div>
      ))}

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Repository URL"
          className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label"
          className="w-32 rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <Button type="submit" variant="default" size="sm">
          Add
        </Button>
      </form>
    </div>
  );
}
