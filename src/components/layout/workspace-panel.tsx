'use client';

import { cn } from '@/lib/ui/cn';
import { ChatView } from '@/components/chat/chat-view';

export function WorkspacePanel({ className }: { className?: string }) {
  return (
    <div className={cn('flex min-h-0 h-full flex-col', className)}>
      <ChatView />
    </div>
  );
}
