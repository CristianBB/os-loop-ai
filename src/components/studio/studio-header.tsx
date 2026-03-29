'use client';

import type { SkillWorkspace } from '@/types/skill-workspace';
import type { StudioState, ProjectRecord, RoleId } from '@/types/studio';
import type { WorkspaceRun } from '@/types/workspace-run';
import { RunStatusBadge } from '@/components/workspace/run-status-badge';
import { RoleBadge } from './role-badge';
import { ROLE_LABELS } from '@/types/studio';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  paused: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
  archived: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

interface StudioHeaderProps {
  workspace: SkillWorkspace;
  studioState: StudioState;
  activeProject: ProjectRecord | null;
  activeRun: WorkspaceRun | null;
}

export function StudioHeader({ workspace, studioState, activeProject, activeRun }: StudioHeaderProps) {
  const currentRole = workspace.currentRole as RoleId | null;
  const isKnownRole = currentRole && currentRole in ROLE_LABELS;

  return (
    <div data-testid="studio-header" className="space-y-2">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-lg font-semibold">{studioState.studioName}</h1>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[workspace.status] ?? ''}`}
        >
          {workspace.status}
        </span>
        {isKnownRole && <RoleBadge role={currentRole} />}
        {activeRun && <RunStatusBadge status={activeRun.status} />}
      </div>

      {activeProject && (
        <div className="space-y-0.5">
          <p className="text-sm font-medium">{activeProject.name}</p>
          <p className="text-xs text-muted-foreground">{activeProject.description}</p>
        </div>
      )}
    </div>
  );
}
