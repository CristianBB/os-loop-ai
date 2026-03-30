'use client';

import type { SkillWorkspace } from '@/types/skill-workspace';
import type { WorkspaceRun } from '@/types/workspace-run';
import { RunStatusBadge } from './run-status-badge';

const WORKSPACE_STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  paused: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
  archived: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

interface WorkspaceHeaderProps {
  workspace: SkillWorkspace;
  activeRun: WorkspaceRun | null;
}

export function WorkspaceHeader({ workspace, activeRun }: WorkspaceHeaderProps) {
  return (
    <div data-testid="workspace-header" className="space-y-2">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold">{workspace.name}</h1>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${WORKSPACE_STATUS_STYLES[workspace.status] ?? ''}`}
        >
          {workspace.status}
        </span>
      </div>

      {workspace.description && (
        <p className="text-sm text-muted-foreground">{workspace.description}</p>
      )}

      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        {activeRun && (
          <>
            <RunStatusBadge status={activeRun.status} />
            {activeRun.currentPhase && <span>Phase: {activeRun.currentPhase}</span>}
            {activeRun.currentRole && <span>Role: {activeRun.currentRole}</span>}
          </>
        )}
      </div>
    </div>
  );
}
