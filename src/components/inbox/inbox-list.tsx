'use client';

import type { InboxItem, InboxAction } from '@/types/inbox';
import { InboxCard } from './inbox-card';

interface InboxListProps {
  items: InboxItem[];
  onAction: (action: InboxAction, item: InboxItem) => void;
}

export function InboxList({ items, onAction }: InboxListProps) {
  if (items.length === 0) {
    return (
      <div data-testid="inbox-list" className="flex items-center justify-center py-12">
        <p className="text-sm text-muted-foreground">No pending items</p>
      </div>
    );
  }

  const attention = items.filter((i) => i.priority === 'high');
  const updates = items.filter((i) => i.priority !== 'high');

  return (
    <div data-testid="inbox-list" className="space-y-6">
      {attention.length > 0 && (
        <section data-testid="inbox-section-attention">
          <h2 className="text-sm font-medium mb-3">Requires Attention</h2>
          <div className="space-y-3">
            {attention.map((item) => (
              <InboxCard key={item.id} item={item} onAction={onAction} />
            ))}
          </div>
        </section>
      )}

      {updates.length > 0 && (
        <section data-testid="inbox-section-updates">
          <h2 className="text-sm font-medium mb-3">Updates</h2>
          <div className="space-y-3">
            {updates.map((item) => (
              <InboxCard key={item.id} item={item} onAction={onAction} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
