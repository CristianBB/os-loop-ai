'use client';

import { useState } from 'react';
import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';
import { WorkspaceArtifactDetail } from './workspace-artifact-detail';
import { cn } from '@/lib/ui/cn';
import type { UUIDv7 } from '@/types';
import type { SkillWorkspaceArtifactStatus } from '@/types/skill-workspace';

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

export function WorkspaceArtifactList() {
  const artifacts = useSkillWorkspaceStore((s) => s.artifacts);
  const [expandedId, setExpandedId] = useState<UUIDv7 | null>(null);

  if (artifacts.length === 0) {
    return <p className="text-xs text-muted-foreground">No artifacts.</p>;
  }

  function toggleExpand(id: UUIDv7) {
    setExpandedId((prev) => (prev === id ? null : id));
  }

  return (
    <div className="space-y-2">
      {artifacts.map((artifact) => (
        <div key={artifact.id}>
          <button
            type="button"
            onClick={() => toggleExpand(artifact.id)}
            className="w-full rounded-md border px-3 py-2 text-left transition-colors hover:bg-accent"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium truncate">{artifact.title}</span>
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
          </button>
          {expandedId === artifact.id && (
            <div className="mt-1 ml-2">
              <WorkspaceArtifactDetail artifact={artifact} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
