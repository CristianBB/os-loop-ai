'use client';

import type { ApprovalRequestedPayload } from '@/types/events';

interface SystemCommandProposal {
  command: string;
  args: string[];
  workingDirectory: string | null;
  reason: string;
}

interface SystemCommandProposalCardProps {
  payload: ApprovalRequestedPayload;
  onApprove?: (requestId: string) => void;
  onApproveAndWhitelist?: (requestId: string, command: string) => void;
  onDeny?: (requestId: string) => void;
}

export function SystemCommandProposalCard({ payload, onApprove, onApproveAndWhitelist, onDeny }: SystemCommandProposalCardProps) {
  const proposal = (payload.gatedAction?.systemCommandProposal ?? null) as SystemCommandProposal | null;
  const fullCommand = proposal
    ? [proposal.command, ...(proposal.args ?? [])].join(' ')
    : null;

  return (
    <div className="space-y-2 overflow-hidden">
      <div className="flex items-center gap-2 min-w-0">
        <TerminalIcon className="h-3 w-3 shrink-0 text-amber-500" />
        <span className="font-medium truncate">Execute Command</span>
      </div>

      {proposal && (
        <div className="space-y-1 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-muted-foreground shrink-0">Command:</span>
            <code className="truncate rounded bg-muted px-1 py-0.5 font-mono">{fullCommand}</code>
          </div>
          {proposal.workingDirectory && (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-muted-foreground shrink-0">Directory:</span>
              <code className="truncate rounded bg-muted px-1 py-0.5">{proposal.workingDirectory}</code>
            </div>
          )}
          {proposal.reason && (
            <div className="pt-1">
              <span className="text-muted-foreground">Reason:</span>
              <p className="mt-0.5 text-foreground break-words">{proposal.reason}</p>
            </div>
          )}
        </div>
      )}

      {(onApprove || onDeny) && payload.requestId ? (
        <div className="flex flex-wrap gap-2">
          {onApprove && (
            <button
              type="button"
              onClick={() => onApprove(payload.requestId)}
              className="rounded-md border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs font-medium text-green-600 hover:bg-green-500/20 dark:text-green-400"
            >
              Approve
            </button>
          )}
          {onApproveAndWhitelist && proposal && (
            <button
              type="button"
              onClick={() => onApproveAndWhitelist(payload.requestId, proposal.command)}
              className="rounded-md border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-600 hover:bg-blue-500/20 dark:text-blue-400"
            >
              Approve &amp; Always Allow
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

function TerminalIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="4 17 10 11 4 5" />
      <line x1="12" x2="20" y1="19" y2="19" />
    </svg>
  );
}
