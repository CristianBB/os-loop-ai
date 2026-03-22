'use client';

import { cn } from '@/lib/ui/cn';
import { NewChatButton } from './new-chat-button';
import { ConversationList } from './conversation-list';

export function ChatSidebar({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-1 flex-col', className)}>
      <div className="p-2">
        <NewChatButton />
      </div>
      <ConversationList />
    </div>
  );
}
