'use client';

import { cn } from '@/lib/ui/cn';
import type { SkillWorkspaceArtifact, SkillWorkspaceArtifactStatus } from '@/types/skill-workspace';
import { RoadmapArtifactRenderer } from '@/components/studio/roadmap-artifact-renderer';

const ARTIFACT_STATUS_CLASSES: Record<SkillWorkspaceArtifactStatus, string> = {
  draft: 'bg-gray-100 text-gray-700',
  pending_approval: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  superseded: 'bg-blue-100 text-blue-700',
};

function formatStatusLabel(status: SkillWorkspaceArtifactStatus): string {
  return status.replace(/_/g, ' ');
}

export function WorkspaceArtifactDetail({ artifact }: { artifact: SkillWorkspaceArtifact }) {
  return (
    <div className="rounded-md border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{artifact.title}</h4>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
            {artifact.type}
          </span>
          <span
            className={cn(
              'rounded px-1.5 py-0.5 text-xs font-medium capitalize',
              ARTIFACT_STATUS_CLASSES[artifact.status],
            )}
          >
            {formatStatusLabel(artifact.status)}
          </span>
        </div>
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Content</p>
        {artifact.type === 'roadmap' ? (
          <div className="mt-1 max-h-64 overflow-auto rounded bg-muted p-2">
            <RoadmapArtifactRenderer content={artifact.content} />
          </div>
        ) : (
          <pre className="mt-1 max-h-64 overflow-auto rounded bg-muted p-2 text-xs">
            {JSON.stringify(artifact.content, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
