'use client';

import type { ApprovalRequest, UUIDv7 } from '@/types';
import { ApprovalCard } from './approval-card';

interface ApprovalListProps {
  approvals: ApprovalRequest[];
  onApprove: (id: UUIDv7) => void;
  onDeny: (id: UUIDv7) => void;
  onCancel: (id: UUIDv7) => void;
  onSelect: (id: UUIDv7) => void;
  emptyMessage?: string;
}

export function ApprovalList({
  approvals,
  onApprove,
  onDeny,
  onCancel,
  onSelect,
  emptyMessage = 'No approval requests',
}: ApprovalListProps) {
  if (approvals.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-muted-foreground" data-testid="empty-approvals">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="approval-list">
      {approvals.map((request) => (
        <ApprovalCard
          key={request.id}
          request={request}
          onApprove={onApprove}
          onDeny={onDeny}
          onCancel={onCancel}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
