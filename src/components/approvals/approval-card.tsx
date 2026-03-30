'use client';

import type { ApprovalRequest, UUIDv7 } from '@/types';
import { ApprovalActions } from './approval-actions';
import { parseApprovalSummary, formatApprovalTitle } from './approval-summary';

interface ApprovalCardProps {
  request: ApprovalRequest;
  onApprove: (id: UUIDv7) => void;
  onDeny: (id: UUIDv7) => void;
  onCancel: (id: UUIDv7) => void;
  onSelect: (id: UUIDv7) => void;
}

export function ApprovalCard({ request, onApprove, onDeny, onCancel, onSelect }: ApprovalCardProps) {
  const statusColors: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800',
    approved: 'bg-green-100 text-green-800',
    denied: 'bg-red-100 text-red-800',
    cancelled: 'bg-gray-100 text-gray-600',
    consumed: 'bg-blue-100 text-blue-800',
    resume_failed: 'bg-red-100 text-red-800',
  };

  const summary = parseApprovalSummary(request.action, request.gatedAction);
  const title = formatApprovalTitle(summary, request.action);

  return (
    <div
      className="rounded-lg border border-border p-4 space-y-2 cursor-pointer hover:bg-muted/50"
      onClick={() => onSelect(request.id)}
      data-testid={`approval-card-${request.id}`}
    >
      <div className="flex items-center justify-between">
        <span className="font-medium text-sm truncate">{title}</span>
        <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[request.status] ?? ''}`}>
          {request.status}
        </span>
      </div>
      {summary.kind === 'system_install' && (
        <>
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground font-mono">{summary.installMethod}</p>
            {summary.installSource === 'recipe' && (
              <span data-testid="install-badge-recipe" className="text-xs px-1.5 py-0.5 rounded-full bg-green-100 text-green-800">Curated Recipe</span>
            )}
            {summary.installSource === 'custom' && (
              <span data-testid="install-badge-custom" className="text-xs px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">Custom Install</span>
            )}
          </div>
        </>
      )}
      {summary.kind === 'system_execute' && summary.args.length > 0 && (
        <p className="text-xs text-muted-foreground font-mono">
          {summary.command} {summary.args.join(' ')}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{request.reason}</p>
      <p className="text-xs text-muted-foreground">
        {new Date(request.requestedAt).toLocaleString()}
      </p>
      {request.status === 'pending' && (
        <ApprovalActions
          requestId={request.id}
          onApprove={onApprove}
          onDeny={onDeny}
          onCancel={onCancel}
        />
      )}
    </div>
  );
}
