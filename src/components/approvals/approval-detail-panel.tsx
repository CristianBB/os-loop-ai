'use client';

import type { ApprovalRequest, UUIDv7 } from '@/types';
import { ApprovalActions } from './approval-actions';

interface ApprovalDetailPanelProps {
  request: ApprovalRequest | null;
  onApprove: (id: UUIDv7) => void;
  onDeny: (id: UUIDv7) => void;
  onCancel: (id: UUIDv7) => void;
  onClose: () => void;
}

export function ApprovalDetailPanel({ request, onApprove, onDeny, onCancel, onClose }: ApprovalDetailPanelProps) {
  if (!request) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border p-4 space-y-4" data-testid="approval-detail-panel">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Approval Detail</h3>
        <button onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">
          Close
        </button>
      </div>

      <div className="space-y-2">
        <div>
          <span className="text-xs text-muted-foreground">Action</span>
          <p className="text-sm font-medium">{request.action}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Reason</span>
          <p className="text-sm">{request.reason}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Status</span>
          <p className="text-sm">{request.status}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Run ID</span>
          <p className="text-xs font-mono">{request.runId}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Requested At</span>
          <p className="text-sm">{new Date(request.requestedAt).toLocaleString()}</p>
        </div>

        {request.gatedDecision && (
          <div>
            <span className="text-xs text-muted-foreground">Gated Decision</span>
            <pre className="text-xs bg-muted p-2 rounded mt-1 overflow-auto max-h-40">
              {JSON.stringify(request.gatedDecision, null, 2)}
            </pre>
          </div>
        )}
      </div>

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
