'use client';

import { useEffect } from 'react';
import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/ui/cn';
import type { SkillWorkspace } from '@/types/skill-workspace';
import type { UUIDv7 } from '@/types';

const STATUS_BADGE_CLASSES: Record<SkillWorkspace['status'], string> = {
  active: 'bg-green-100 text-green-700',
  paused: 'bg-yellow-100 text-yellow-700',
  archived: 'bg-gray-100 text-gray-600',
};

function formatRelativeTime(isoDate: string): string {
  const now = Date.now();
  const then = new Date(isoDate).getTime();
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo ago`;
  return `${Math.floor(diffMonths / 12)}y ago`;
}

export function SkillWorkspaceList({ skillId }: { skillId: string }) {
  const workspaces = useSkillWorkspaceStore((s) => s.workspaces);
  const selectedWorkspaceId = useSkillWorkspaceStore((s) => s.selectedWorkspaceId);
  const loading = useSkillWorkspaceStore((s) => s.loading);
  const error = useSkillWorkspaceStore((s) => s.error);
  const loadWorkspaces = useSkillWorkspaceStore((s) => s.loadWorkspaces);
  const selectWorkspace = useSkillWorkspaceStore((s) => s.selectWorkspace);
  const pauseWorkspace = useSkillWorkspaceStore((s) => s.pauseWorkspace);
  const resumeWorkspace = useSkillWorkspaceStore((s) => s.resumeWorkspace);
  const archiveWorkspace = useSkillWorkspaceStore((s) => s.archiveWorkspace);

  useEffect(() => {
    loadWorkspaces(skillId);
  }, [skillId, loadWorkspaces]);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading workspaces...</p>;
  }

  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }

  if (workspaces.length === 0) {
    return <p className="text-sm text-muted-foreground">No workspaces yet.</p>;
  }

  function handlePauseResume(e: React.MouseEvent, workspace: SkillWorkspace) {
    e.stopPropagation();
    if (workspace.status === 'active') {
      pauseWorkspace(workspace.id);
    } else if (workspace.status === 'paused') {
      resumeWorkspace(workspace.id);
    }
  }

  function handleArchive(e: React.MouseEvent, id: UUIDv7) {
    e.stopPropagation();
    archiveWorkspace(id);
  }

  return (
    <div className="space-y-2">
      {workspaces.map((ws) => (
        <div
          key={ws.id}
          role="button"
          tabIndex={0}
          onClick={() => selectWorkspace(ws.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              selectWorkspace(ws.id);
            }
          }}
          className={cn(
            'w-full rounded-lg border p-3 text-left transition-colors hover:bg-accent cursor-pointer',
            selectedWorkspaceId === ws.id && 'ring-2 ring-primary',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold truncate">{ws.name}</span>
            <span
              className={cn(
                'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium capitalize',
                STATUS_BADGE_CLASSES[ws.status],
              )}
            >
              {ws.status}
            </span>
          </div>

          {ws.currentPhase && (
            <p className="mt-1 text-xs text-muted-foreground">
              Phase: {ws.currentPhase}
            </p>
          )}

          <p className="mt-1 text-xs text-muted-foreground">
            Updated {formatRelativeTime(ws.updatedAt)}
          </p>

          {ws.status !== 'archived' && (
            <div className="mt-2 flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => handlePauseResume(e, ws)}
              >
                {ws.status === 'active' ? 'Pause' : 'Resume'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => handleArchive(e, ws.id)}
              >
                Archive
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
