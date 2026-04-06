'use client';

import type { InboxItem, InboxAction } from '@/types/inbox';

const KIND_LABELS: Record<string, string> = {
  user_input: 'Input Required',
  approval: 'Approval Needed',
  phase_completed: 'Phase Completed',
  recoverable_failure: 'Run Failed',
  bridge_rejection: 'Bridge Rejected',
  bridge_unavailable: 'Bridge Offline',
};

const ACTION_LABELS: Record<InboxAction, string> = {
  answer: 'Answer',
  review: 'Review',
  open_workspace: 'Open',
  retry: 'Retry',
  continue: 'Continue',
  connect_bridge: 'Connect',
  dismiss: 'Dismiss',
  mark_read: 'Mark as read',
  delete: 'Delete',
};

const ACTION_STYLES: Record<string, string> = {
  answer: 'bg-primary text-primary-foreground hover:bg-primary/90',
  review: 'bg-primary text-primary-foreground hover:bg-primary/90',
  retry: 'bg-amber-600 text-white hover:bg-amber-700',
  connect_bridge: 'bg-amber-600 text-white hover:bg-amber-700',
  dismiss: 'text-muted-foreground hover:text-foreground hover:bg-muted',
  open_workspace: 'text-muted-foreground hover:text-foreground hover:bg-muted',
  continue: 'bg-primary text-primary-foreground hover:bg-primary/90',
  mark_read: 'text-muted-foreground hover:text-foreground hover:bg-muted',
  delete: 'text-destructive hover:text-destructive hover:bg-destructive/10',
};

const PRIORITY_INDICATOR: Record<string, string> = {
  high: 'border-l-destructive',
  medium: 'border-l-amber-500',
  low: 'border-l-muted',
};

interface InboxCardProps {
  item: InboxItem;
  onAction: (action: InboxAction, item: InboxItem) => void;
}

export function InboxCard({ item, onAction }: InboxCardProps) {
  return (
    <div
      data-testid="inbox-card"
      className={`rounded-lg border border-l-4 ${PRIORITY_INDICATOR[item.priority]} bg-card p-4 space-y-2 ${item.read ? 'opacity-60' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {KIND_LABELS[item.kind] ?? item.kind}
          </p>
          <h3 className="text-sm font-medium text-card-foreground truncate mt-0.5">{item.title}</h3>
          <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{item.summary}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        {item.actions.map((action) => (
          <button
            key={action}
            data-testid={`inbox-action-${action}`}
            onClick={() => onAction(action, item)}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${ACTION_STYLES[action] ?? 'hover:bg-muted'}`}
          >
            {ACTION_LABELS[action]}
          </button>
        ))}
      </div>
    </div>
  );
}
