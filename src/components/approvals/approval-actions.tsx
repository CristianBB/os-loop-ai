'use client';

import { Button } from '@/components/ui/button';
import type { UUIDv7 } from '@/types';

interface ApprovalActionsProps {
  requestId: UUIDv7;
  onApprove: (id: UUIDv7) => void;
  onDeny: (id: UUIDv7) => void;
  onCancel: (id: UUIDv7) => void;
}

export function ApprovalActions({ requestId, onApprove, onDeny, onCancel }: ApprovalActionsProps) {
  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        onClick={() => onApprove(requestId)}
        data-testid="approve-button"
      >
        Approve
      </Button>
      <Button
        size="sm"
        variant="destructive"
        onClick={() => onDeny(requestId)}
        data-testid="deny-button"
      >
        Deny
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => onCancel(requestId)}
        data-testid="cancel-button"
      >
        Cancel
      </Button>
    </div>
  );
}
