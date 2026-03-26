'use client';

import { SkillStateBadge } from './skill-state-badge';
import type { SkillVersionListItem } from '@/types';

export function VersionList({ versions }: { versions: SkillVersionListItem[] }) {
  const sorted = [...versions].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );

  if (sorted.length === 0) {
    return <p className="text-xs text-muted-foreground">No versions yet.</p>;
  }

  return (
    <div className="space-y-2">
      {sorted.map((v) => (
        <div key={v.skillVersionId} className="flex items-center justify-between rounded-md border px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">v{v.version}</span>
              <SkillStateBadge state={v.status} />
              <span className="text-xs text-muted-foreground capitalize">{v.createdBy}</span>
            </div>
            {v.changelog && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{v.changelog}</p>
            )}
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">
            {new Date(v.createdAt).toLocaleDateString()}
          </span>
        </div>
      ))}
    </div>
  );
}
