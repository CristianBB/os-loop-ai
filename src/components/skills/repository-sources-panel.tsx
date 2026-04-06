'use client';

import { useState, useCallback } from 'react';
import { useSkillStore, useSkillStoreApi } from '@/stores/skill-store-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';
import type { MarketplaceRepositorySource } from '@/types/marketplace-repository';

function extractBranch(source: MarketplaceRepositorySource): string {
  return source.branchOverride ?? 'main';
}

function BranchSelector({
  sourceId,
  currentBranch,
  onChangeBranch,
}: {
  sourceId: string;
  currentBranch: string;
  onChangeBranch: (id: string, branch: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [branch, setBranch] = useState(currentBranch);
  const [saving, setSaving] = useState(false);

  const handleSave = useCallback(async () => {
    const trimmed = branch.trim();
    if (!trimmed || trimmed === currentBranch) {
      setEditing(false);
      return;
    }
    setSaving(true);
    await onChangeBranch(sourceId, trimmed);
    setSaving(false);
    setEditing(false);
  }, [branch, currentBranch, sourceId, onChangeBranch]);

  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="cursor-pointer inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-xs font-mono text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
        title="Click to change branch"
      >
        <BranchIcon />
        {currentBranch}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <BranchIcon className="text-muted-foreground shrink-0" />
      <input
        type="text"
        value={branch}
        onChange={(e) => setBranch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); handleSave(); }
          if (e.key === 'Escape') { setEditing(false); setBranch(currentBranch); }
        }}
        className="w-32 rounded-md border border-input bg-background px-2 py-0.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
        placeholder="branch name"
        disabled={saving}
        autoFocus
      />
      <Button
        variant="ghost"
        size="sm"
        onClick={handleSave}
        disabled={saving || !branch.trim()}
        className="h-6 px-2 text-xs"
      >
        {saving ? '...' : 'Set'}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => { setEditing(false); setBranch(currentBranch); }}
        disabled={saving}
        className="h-6 px-1 text-xs text-muted-foreground"
      >
        ✕
      </Button>
    </div>
  );
}

function BranchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={cn('h-3 w-3', className)}>
      <path d="M9.5 3.25a2.25 2.25 0 1 1 3 2.122V6A2.5 2.5 0 0 1 10 8.5H6a1 1 0 0 0-1 1v1.128a2.251 2.251 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.5 0v1.836A2.493 2.493 0 0 1 6 7h4a1 1 0 0 0 1-1v-.628A2.25 2.25 0 0 1 9.5 3.25Zm-6 0a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Zm8.25-.75a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5ZM4.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z" />
    </svg>
  );
}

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

  const handleChangeBranch = useCallback(
    async (id: string, branch: string) => {
      await storeApi.getState().updateRepositorySourceBranch(id, branch);
    },
    [storeApi],
  );

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <h3 className="text-xs font-semibold">Repository Sources</h3>

      {loading && <p className="text-xs text-muted-foreground">Loading sources...</p>}

      {sorted.map((source) => {
        const currentBranch = extractBranch(source);
        return (
          <div
            key={source.id}
            className="rounded-md border px-3 py-2 text-sm space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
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

            <div className="flex items-center gap-2">
              <p className="truncate text-xs text-muted-foreground flex-1">{source.remoteUrl}</p>
              <BranchSelector
                sourceId={source.id}
                currentBranch={currentBranch}
                onChangeBranch={handleChangeBranch}
              />
            </div>
          </div>
        );
      })}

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
