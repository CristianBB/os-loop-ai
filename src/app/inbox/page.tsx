'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useInboxStore } from '@/stores/inbox-store-context';
import { InboxList } from '@/components/inbox/inbox-list';
import { InboxBadge } from '@/components/inbox/inbox-badge';
import type { InboxAction, InboxItem } from '@/types/inbox';

export default function InboxPage() {
  const items = useInboxStore((s) => s.items);
  const loading = useInboxStore((s) => s.loading);
  const pendingCount = useInboxStore((s) => s.pendingCount);
  const loadInbox = useInboxStore((s) => s.loadInbox);
  const dismissItem = useInboxStore((s) => s.dismissItem);
  const markAsRead = useInboxStore((s) => s.markAsRead);
  const deleteItem = useInboxStore((s) => s.deleteItem);
  const router = useRouter();

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  function handleAction(action: InboxAction, item: InboxItem) {
    switch (action) {
      case 'answer':
      case 'open_workspace':
      case 'retry':
      case 'continue':
        if (item.workspaceId) {
          if (item.skillHasViews && item.skillDefinitionId) {
            router.push(`/skill/${item.skillDefinitionId}/${item.workspaceId}`);
          } else {
            router.push(`/workspaces/${item.workspaceId}`);
          }
        }
        break;
      case 'review':
        if (item.sessionId) {
          router.push(`/chat/${item.sessionId}`);
        }
        break;
      case 'connect_bridge':
        router.push('/settings');
        break;
      case 'dismiss':
        dismissItem(item.id);
        break;
      case 'mark_read':
        void markAsRead(item.id);
        break;
      case 'delete':
        void deleteItem(item.id);
        break;
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Loading inbox...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold">Inbox</h1>
        <InboxBadge count={pendingCount} />
      </div>
      <InboxList items={items} onAction={handleAction} />
    </div>
  );
}
