'use client';

import type { MemoryEntry, UUIDv7 } from '@/types';
import { cn } from '@/lib/ui/cn';
import { Button } from '@/components/ui/button';

const CATEGORY_STYLES: Record<string, string> = {
  episodic: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  semantic: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  user: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
  checkpoint: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
};

export function MemoryCard({
  entry,
  onDelete,
}: {
  entry: MemoryEntry;
  onDelete: (id: UUIDv7) => void;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium shrink-0',
              CATEGORY_STYLES[entry.category] ?? 'bg-muted text-muted-foreground',
            )}
          >
            {entry.category}
          </span>
          {entry.title && (
            <span className="text-sm font-medium text-foreground truncate">
              {entry.title}
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete(entry.id)}
          className="text-muted-foreground hover:text-destructive shrink-0 h-7 w-7 p-0"
          aria-label="Delete memory"
        >
          <TrashIcon className="h-3.5 w-3.5" />
        </Button>
      </div>

      <p className="text-sm text-muted-foreground line-clamp-3">
        {entry.content}
      </p>

      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span>Confidence: {(entry.confidence * 100).toFixed(0)}%</span>
        <span>Importance: {(entry.importance * 100).toFixed(0)}%</span>
        {entry.sensitivity !== 'normal' && (
          <span className="text-amber-600 dark:text-amber-400">
            {entry.sensitivity}
          </span>
        )}
      </div>

      {entry.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {entry.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="text-xs text-muted-foreground/60">
        {new Date(entry.createdAt).toLocaleString()}
        {entry.accessCount > 0 && ` \u00b7 accessed ${entry.accessCount} times`}
      </div>
    </div>
  );
}

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}
