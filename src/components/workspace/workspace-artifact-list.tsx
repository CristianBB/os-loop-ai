'use client';

import type { SkillWorkspaceArtifact } from '@/types/skill-workspace';

const ARTIFACT_STATUS_STYLES: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
  pending_approval: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
  approved: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  rejected: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  superseded: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

export function WorkspaceArtifactList({ artifacts }: { artifacts: SkillWorkspaceArtifact[] }) {
  if (artifacts.length === 0) return null;

  return (
    <div data-testid="workspace-artifact-list" className="space-y-3">
      <h2 className="text-sm font-medium">Artifacts</h2>
      <div className="space-y-2">
        {artifacts.map((artifact) => (
          <div key={artifact.id} className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-medium truncate">{artifact.title}</span>
              <span className="text-muted-foreground">({artifact.type})</span>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${ARTIFACT_STATUS_STYLES[artifact.status] ?? ''}`}
            >
              {artifact.status.replace(/_/g, ' ')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
