'use client';

import { useCallback } from 'react';
import { useApprovalStore, useApprovalStoreApi } from '@/stores/approval-store-context';
import type { ApprovalRequestedPayload } from '@/types/events';
import type { UUIDv7 } from '@/types';
import { McpServerProposalCard } from './mcp-server-proposal-card';
import { SystemCommandProposalCard } from './system-command-proposal-card';

export interface InlineApprovalCardProps {
  requestId: string;
  runId: string;
  action: string;
  reason: string;
  options: string[];
  gatedAction?: Record<string, unknown>;
}

export function InlineApprovalCard({
  requestId,
  action,
  reason,
  options,
  gatedAction,
}: InlineApprovalCardProps) {
  const approvalStoreApi = useApprovalStoreApi();
  const isPending = useApprovalStore((s) =>
    s.pendingApprovals.some((r) => r.id === requestId),
  );

  const handleApprove = useCallback(
    (id: string) => approvalStoreApi.getState().approveRequest(id as UUIDv7),
    [approvalStoreApi],
  );

  const handleDeny = useCallback(
    (id: string) => approvalStoreApi.getState().denyRequest(id as UUIDv7),
    [approvalStoreApi],
  );

  const handleApproveAndWhitelist = useCallback(
    (id: string, command: string) =>
      approvalStoreApi.getState().approveAndWhitelistRequest(id as UUIDv7, command),
    [approvalStoreApi],
  );

  // Build a payload-compatible object for the specialized cards
  const payload: ApprovalRequestedPayload = {
    requestId,
    action,
    reason,
    options,
    gatedAction,
  };

  // Already resolved — show status badge
  if (!isPending) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <CheckCircleIcon className="h-3.5 w-3.5 text-green-500" />
        <span>Approval resolved</span>
      </div>
    );
  }

  // Delegate to specialized cards when gatedAction metadata is present
  if (gatedAction?.mcpServerProposal) {
    return (
      <McpServerProposalCard
        payload={payload}
        onApprove={handleApprove}
        onDeny={handleDeny}
      />
    );
  }

  if (gatedAction?.systemCommandProposal) {
    return (
      <SystemCommandProposalCard
        payload={payload}
        onApprove={handleApprove}
        onApproveAndWhitelist={handleApproveAndWhitelist}
        onDeny={handleDeny}
      />
    );
  }

  // Generic approval card
  const actionLabel = action.length > 80 ? `${action.slice(0, 77)}...` : action;

  return (
    <div className="space-y-2 overflow-hidden">
      <div className="flex items-center gap-2 min-w-0">
        <ShieldIcon className="h-3.5 w-3.5 shrink-0 text-amber-500" />
        <span className="font-medium text-sm truncate">{actionLabel}</span>
      </div>
      <p className="text-xs text-muted-foreground break-words">{reason}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => handleApprove(requestId)}
          className="rounded-md border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs font-medium text-green-600 hover:bg-green-500/20 dark:text-green-400"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => handleDeny(requestId)}
          className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400"
        >
          Deny
        </button>
      </div>
    </div>
  );
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    </svg>
  );
}

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
