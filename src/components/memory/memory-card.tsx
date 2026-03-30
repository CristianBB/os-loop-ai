'use client';

import { useState } from 'react';
import type { MemoryEntry, UUIDv7 } from '@/types';
import type { MemoryEntryPatch } from '@/stores/memory-store';
import { cn } from '@/lib/ui/cn';
import { Button } from '@/components/ui/button';

const CATEGORY_STYLES: Record<string, string> = {
  episodic: 'bg-blue-500 text-white dark:bg-blue-600 dark:text-white',
  semantic: 'bg-green-600 text-white dark:bg-green-600 dark:text-white',
  user: 'bg-purple-600 text-white dark:bg-purple-500 dark:text-white',
  checkpoint: 'bg-amber-500 text-white dark:bg-amber-600 dark:text-white',
};

export function MemoryCard({
  entry,
  onDelete,
  onUpdate,
}: {
  entry: MemoryEntry;
  onDelete: (id: UUIDv7) => void;
  onUpdate: (id: UUIDv7, patch: MemoryEntryPatch) => Promise<void>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(entry.title ?? '');
  const [editContent, setEditContent] = useState(entry.content);
  const [editConfidence, setEditConfidence] = useState(Math.round(entry.confidence * 100));
  const [editImportance, setEditImportance] = useState(Math.round(entry.importance * 100));
  const [editTags, setEditTags] = useState(entry.tags.join(', '));
  const [saving, setSaving] = useState(false);

  function startEditing() {
    setEditTitle(entry.title ?? '');
    setEditContent(entry.content);
    setEditConfidence(Math.round(entry.confidence * 100));
    setEditImportance(Math.round(entry.importance * 100));
    setEditTags(entry.tags.join(', '));
    setIsEditing(true);
  }

  async function handleSave() {
    setSaving(true);
    const tags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await onUpdate(entry.id, {
      title: editTitle || null,
      content: editContent,
      confidence: editConfidence / 100,
      importance: editImportance / 100,
      tags,
    });
    setSaving(false);
    setIsEditing(false);
  }

  if (isEditing) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium shrink-0',
              CATEGORY_STYLES[entry.category] ?? 'bg-muted text-muted-foreground',
            )}
          >
            {entry.category}
          </span>
          <span className="text-xs text-muted-foreground">Editing</span>
        </div>

        <div className="space-y-2">
          <input
            type="text"
            placeholder="Title (optional)"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={3}
            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-y"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-xs text-muted-foreground">Confidence: {editConfidence}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={editConfidence}
              onChange={(e) => setEditConfidence(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted-foreground">Importance: {editImportance}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={editImportance}
              onChange={(e) => setEditImportance(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </label>
        </div>

        <input
          type="text"
          placeholder="Tags (comma-separated)"
          value={editTags}
          onChange={(e) => setEditTags(e.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />

        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsEditing(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || !editContent.trim()}
          >
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </div>
    );
  }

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
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={startEditing}
            className="text-muted-foreground hover:text-foreground h-7 w-7 p-0"
            aria-label="Edit memory"
          >
            <PencilIcon className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(entry.id)}
            className="text-muted-foreground hover:text-destructive h-7 w-7 p-0"
            aria-label="Delete memory"
          >
            <TrashIcon className="h-3.5 w-3.5" />
          </Button>
        </div>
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
              className="inline-flex items-center rounded-md border border-border bg-accent px-1.5 py-0.5 text-xs text-accent-foreground"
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

function PencilIcon({ className }: { className?: string }) {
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
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
    </svg>
  );
}
