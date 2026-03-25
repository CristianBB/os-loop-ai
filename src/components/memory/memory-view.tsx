'use client';

import { useEffect, useMemo } from 'react';
import { useMemoryStore } from '@/stores/memory-store-context';
import { MemoryCard } from './memory-card';
import { cn } from '@/lib/ui/cn';
import { Loading } from '@/components/primitives/loading';
import type { MemoryCategory } from '@/types';

const FILTER_TABS: Array<{ id: MemoryCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'episodic', label: 'Episodic' },
  { id: 'semantic', label: 'Semantic' },
  { id: 'user', label: 'User' },
  { id: 'checkpoint', label: 'Checkpoint' },
];

export function MemoryView() {
  const entries = useMemoryStore((s) => s.entries);
  const loading = useMemoryStore((s) => s.loading);
  const filter = useMemoryStore((s) => s.filter);
  const searchQuery = useMemoryStore((s) => s.searchQuery);
  const setFilter = useMemoryStore((s) => s.setFilter);
  const setSearchQuery = useMemoryStore((s) => s.setSearchQuery);
  const loadEntries = useMemoryStore((s) => s.loadEntries);
  const deleteEntry = useMemoryStore((s) => s.deleteEntry);
  const updateEntry = useMemoryStore((s) => s.updateEntry);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return entries;
    const q = searchQuery.toLowerCase();
    return entries.filter(
      (e) =>
        (e.title?.toLowerCase().includes(q) ?? false) ||
        e.content.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [entries, searchQuery]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-6 pt-6 pb-0">
        <h1 className="text-lg font-semibold text-foreground mb-4">Memory</h1>
        <div role="tablist" className="flex gap-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={cn(
                'px-3 py-2 text-sm font-medium rounded-t-md transition-colors',
                filter === tab.id
                  ? 'bg-background text-foreground border border-b-0 border-border'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-6 py-4">
        <input
          type="text"
          placeholder="Search memories..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      <div className="flex-1 overflow-auto px-6 pb-6">
        {loading ? (
          <Loading label="Loading memories..." />
        ) : filtered.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            {searchQuery ? 'No memories match your search.' : 'No memories stored yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {filtered.length} {filtered.length === 1 ? 'memory' : 'memories'}
            </p>
            {filtered.map((entry) => (
              <MemoryCard
                key={entry.id}
                entry={entry}
                onDelete={deleteEntry}
                onUpdate={updateEntry}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
