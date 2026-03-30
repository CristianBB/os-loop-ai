'use client';

import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { Button } from '@/components/ui/button';
import { WorkspaceArtifactList } from './workspace-artifact-list';
import { WorkspaceApprovalRefList } from './workspace-approval-ref-list';
import { cn } from '@/lib/ui/cn';
import type { SkillWorkspaceStatus } from '@/types/skill-workspace';

const STATUS_BADGE_CLASSES: Record<SkillWorkspaceStatus, string> = {
  active: 'bg-green-100 text-green-700',
  paused: 'bg-yellow-100 text-yellow-700',
  archived: 'bg-gray-100 text-gray-600',
};

function isNonEmpty(obj: Record<string, unknown>): boolean {
  return Object.keys(obj).length > 0;
}

export function WorkspaceDetailPanel() {
  const workspace = useSkillWorkspaceStore((s) => s.selectedWorkspace);
  const pauseWorkspace = useSkillWorkspaceStore((s) => s.pauseWorkspace);
  const resumeWorkspace = useSkillWorkspaceStore((s) => s.resumeWorkspace);
  const archiveWorkspace = useSkillWorkspaceStore((s) => s.archiveWorkspace);

  if (!workspace) {
    return (
      <p className="text-sm text-muted-foreground">
        Select a workspace to view details.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border p-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold">{workspace.name}</h3>
          <span
            className={cn(
              'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium capitalize',
              STATUS_BADGE_CLASSES[workspace.status],
            )}
          >
            {workspace.status}
          </span>
        </div>

        {workspace.description && (
          <p className="mt-2 text-sm text-muted-foreground">{workspace.description}</p>
        )}

        <div className="mt-3 space-y-1 text-xs text-muted-foreground">
          {workspace.currentPhase && (
            <p>Phase: <span className="font-medium text-foreground">{workspace.currentPhase}</span></p>
          )}
          {workspace.currentRole && (
            <p>Role: <span className="font-medium text-foreground">{workspace.currentRole}</span></p>
          )}
        </div>

        {isNonEmpty(workspace.metadata) && (
          <div className="mt-4">
            <p className="text-xs font-medium text-muted-foreground">Metadata</p>
            <pre className="mt-1 max-h-48 overflow-auto rounded bg-muted p-2 text-xs">
              {JSON.stringify(workspace.metadata, null, 2)}
            </pre>
          </div>
        )}

        {isNonEmpty(workspace.state) && (
          <div className="mt-4">
            <p className="text-xs font-medium text-muted-foreground">State</p>
            <pre className="mt-1 max-h-48 overflow-auto rounded bg-muted p-2 text-xs">
              {JSON.stringify(workspace.state, null, 2)}
            </pre>
          </div>
        )}

        {workspace.status !== 'archived' && (
          <div className="mt-4 flex items-center gap-2">
            {workspace.status === 'active' ? (
              <Button variant="outline" size="sm" onClick={() => pauseWorkspace(workspace.id)}>
                Pause
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => resumeWorkspace(workspace.id)}>
                Resume
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => archiveWorkspace(workspace.id)}>
              Archive
            </Button>
          </div>
        )}
      </div>

      <div>
        <h4 className="text-sm font-semibold">Artifacts</h4>
        <div className="mt-2">
          <WorkspaceArtifactList />
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold">Approval References</h4>
        <div className="mt-2">
          <WorkspaceApprovalRefList />
        </div>
      </div>
    </div>
  );
}
