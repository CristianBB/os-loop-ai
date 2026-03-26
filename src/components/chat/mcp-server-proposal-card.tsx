'use client';

import type { ApprovalRequestedPayload } from '@/types/events';

interface McpServerProposal {
  name: string;
  url: string;
  transportType: string;
  reason: string;
}

interface McpServerProposalCardProps {
  payload: ApprovalRequestedPayload;
  onApprove?: (requestId: string) => void;
  onDeny?: (requestId: string) => void;
}

export function McpServerProposalCard({ payload, onApprove, onDeny }: McpServerProposalCardProps) {
  const proposal = (payload.gatedAction?.mcpServerProposal ?? null) as McpServerProposal | null;

  return (
    <div className="space-y-2 overflow-hidden">
      <div className="flex items-center gap-2 min-w-0">
        <ServerIcon className="h-3 w-3 shrink-0 text-blue-500" />
        <span className="font-medium truncate">Add MCP Server</span>
      </div>

      {proposal && (
        <div className="space-y-1 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Name:</span>
            <span className="font-medium">{proposal.name}</span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-muted-foreground shrink-0">URL:</span>
            <code className="truncate rounded bg-muted px-1 py-0.5">{proposal.url}</code>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Transport:</span>
            <span className="inline-flex items-center rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium">
              {proposal.transportType}
            </span>
          </div>
          {proposal.reason && (
            <div className="pt-1">
              <span className="text-muted-foreground">Reason:</span>
              <p className="mt-0.5 text-foreground break-words">{proposal.reason}</p>
            </div>
          )}
        </div>
      )}

      {(onApprove || onDeny) && payload.requestId ? (
        <div className="flex gap-2">
          {onApprove && (
            <button
              type="button"
              onClick={() => onApprove(payload.requestId)}
              className="rounded-md border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs font-medium text-green-600 hover:bg-green-500/20 dark:text-green-400"
            >
              Approve
            </button>
          )}
          {onDeny && (
            <button
              type="button"
              onClick={() => onDeny(payload.requestId)}
              className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400"
            >
              Deny
            </button>
          )}
        </div>
      ) : (
        <div className="flex gap-2">
          {payload.options.map((opt: string) => (
            <span
              key={opt}
              className="rounded-md border border-border px-2 py-0.5 text-xs"
            >
              {opt}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function ServerIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="20" height="8" x="2" y="2" rx="2" ry="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" ry="2" />
      <line x1="6" x2="6.01" y1="6" y2="6" />
      <line x1="6" x2="6.01" y1="18" y2="18" />
    </svg>
  );
}
