'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/ui/cn';
import { useChatStore } from '@/stores/chat-store-context';
import { ConversationItem } from './conversation-item';

export function ConversationList({ className }: { className?: string }) {
  const router = useRouter();
  const sessions = useChatStore((s) => s.sessions);
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const switchChat = useChatStore((s) => s.switchChat);
  const renameChat = useChatStore((s) => s.renameChat);
  const archiveChat = useChatStore((s) => s.archiveChat);
  const loadSessions = useChatStore((s) => s.loadSessions);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  if (sessions.length === 0) {
    return (
      <div className={cn('flex flex-1 items-center justify-center p-4', className)}>
        <p className="text-sm text-muted-foreground">No conversations yet</p>
      </div>
    );
  }

  return (
    <div role="list" className={cn('flex-1 space-y-1 overflow-y-auto p-2', className)}>
      {sessions.map((session) => (
        <ConversationItem
          key={session.id}
          session={session}
          isActive={session.id === activeSessionId}
          onSelect={() => { switchChat(session.id); router.push(`/chat/${session.id}`); }}
          onRename={(title) => renameChat(session.id, title)}
          onArchive={() => { void archiveChat(session.id).then(() => { if (session.id === activeSessionId) router.push('/'); }); }}
        />
      ))}
    </div>
  );
}
