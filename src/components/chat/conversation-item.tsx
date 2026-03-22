'use client';

import { useState, useCallback } from 'react';
import type { ConversationSession } from '@/types';
import { cn } from '@/lib/ui/cn';
import { Button } from '@/components/ui/button';

export interface ConversationItemProps {
  session: ConversationSession;
  isActive: boolean;
  onSelect: () => void;
  onRename: (title: string) => void;
  onArchive: () => void;
}

export function ConversationItem({
  session,
  isActive,
  onSelect,
  onRename,
  onArchive,
}: ConversationItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState('');

  const startRename = useCallback(() => {
    setEditValue(session.title ?? '');
    setIsEditing(true);
  }, [session.title]);

  const commitRename = useCallback(() => {
    const trimmed = editValue.trim();
    if (trimmed) {
      onRename(trimmed);
    }
    setIsEditing(false);
  }, [editValue, onRename]);

  return (
    <div
      role="listitem"
      className={cn(
        'group flex items-center gap-2 rounded-lg px-3 py-2 text-sm cursor-pointer transition-colors',
        isActive
          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
          : 'text-sidebar-foreground hover:bg-sidebar-accent/50',
      )}
      onClick={onSelect}
    >
      {isEditing ? (
        <input
          aria-label="Rename conversation"
          className="flex-1 bg-transparent border-b border-sidebar-border outline-none text-sm"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename();
            if (e.key === 'Escape') setIsEditing(false);
          }}
          autoFocus
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span className="flex-1 truncate">
          {session.title ?? 'New conversation'}
        </span>
      )}
      {!isEditing && (
        <div className="hidden gap-1 group-hover:flex">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            aria-label="Rename"
            onClick={(e) => {
              e.stopPropagation();
              startRename();
            }}
          >
            <PencilIcon className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            aria-label="Archive"
            onClick={(e) => {
              e.stopPropagation();
              onArchive();
            }}
          >
            <ArchiveIcon className="h-3 w-3" />
          </Button>
        </div>
      )}
    </div>
  );
}

function PencilIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
    </svg>
  );
}

function ArchiveIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="20" height="5" x="2" y="3" rx="1" />
      <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
      <path d="M10 12h4" />
    </svg>
  );
}
