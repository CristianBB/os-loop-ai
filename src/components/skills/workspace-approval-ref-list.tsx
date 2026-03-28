'use client';

import { useSkillWorkspaceStore } from '@/stores/skill-workspace-store-context';

function truncateId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 8)}...${id.slice(-4)}`;
}

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString();
}

export function WorkspaceApprovalRefList() {
  const approvalRefs = useSkillWorkspaceStore((s) => s.approvalRefs);

  if (approvalRefs.length === 0) {
    return <p className="text-xs text-muted-foreground">No approval references.</p>;
  }

  return (
    <div className="space-y-2">
      {approvalRefs.map((ref) => (
        <div
          key={ref.id}
          className="rounded-md border px-3 py-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-medium truncate" title={ref.approvalId}>
                {truncateId(ref.approvalId)}
              </span>
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
                {ref.kind}
              </span>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDate(ref.createdAt)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
