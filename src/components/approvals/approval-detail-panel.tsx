'use client';

import { useState } from 'react';
import type { ApprovalRequest, UUIDv7 } from '@/types';
import { ApprovalActions } from './approval-actions';
import { parseApprovalSummary, formatApprovalTitle } from './approval-summary';

interface ApprovalDetailPanelProps {
  request: ApprovalRequest | null;
  onApprove: (id: UUIDv7) => void;
  onDeny: (id: UUIDv7) => void;
  onCancel: (id: UUIDv7) => void;
  onClose: () => void;
}

export function ApprovalDetailPanel({ request, onApprove, onDeny, onCancel, onClose }: ApprovalDetailPanelProps) {
  const [rawExpanded, setRawExpanded] = useState(false);

  if (!request) {
    return null;
  }

  const summary = parseApprovalSummary(request.action, request.gatedAction);
  const title = formatApprovalTitle(summary, request.action);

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
          <p className="text-sm font-medium">{title}</p>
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

        {summary.kind === 'system_install' && (
          <div className="space-y-2 border-t border-border pt-2">
            <div>
              <span className="text-xs text-muted-foreground">Tool Name</span>
              <p className="text-sm">{summary.toolName}</p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Install Method</span>
              <p className="text-sm bg-muted p-2 rounded font-mono">{summary.installMethod}</p>
            </div>
            {summary.packageManager && (
              <div>
                <span className="text-xs text-muted-foreground">Package Manager</span>
                <p className="text-sm">{summary.packageManager}</p>
              </div>
            )}
            {summary.installSource === 'recipe' && (
              <div data-testid="install-source-recipe-indicator" className="flex items-start gap-2 rounded-md bg-green-50 p-2">
                <span className="text-xs px-1.5 py-0.5 rounded-full bg-green-100 text-green-800 whitespace-nowrap">Verified Recipe</span>
                <p className="text-xs text-green-700">This command comes from a curated install recipe maintained by OS Loop Bridge.</p>
              </div>
            )}
            {summary.installSource === 'custom' && (
              <div data-testid="install-source-custom-warning" className="flex items-start gap-2 rounded-md bg-amber-50 p-2">
                <span className="text-xs px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap">Agent-Proposed Command</span>
                <p className="text-xs text-amber-700">This install command was proposed by the AI agent, not from a curated recipe. Review carefully before approving.</p>
              </div>
            )}
          </div>
        )}

        {summary.kind === 'system_execute' && (
          <div className="space-y-2 border-t border-border pt-2">
            <div>
              <span className="text-xs text-muted-foreground">Command</span>
              <p className="text-sm font-mono">{summary.command}</p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Arguments</span>
              <p className="text-sm font-mono">{summary.args.join(' ')}</p>
            </div>
            {summary.workingDirectory && (
              <div>
                <span className="text-xs text-muted-foreground">Working Directory</span>
                <p className="text-sm font-mono">{summary.workingDirectory}</p>
              </div>
            )}
          </div>
        )}

        {request.gatedAction && (
          <div>
            <button
              onClick={() => setRawExpanded(!rawExpanded)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              {rawExpanded ? 'Hide' : 'Show'} raw details
            </button>
            {rawExpanded && (
              <pre className="text-xs bg-muted p-2 rounded mt-1 overflow-auto max-h-40">
                {JSON.stringify(request.gatedAction, null, 2)}
              </pre>
            )}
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
