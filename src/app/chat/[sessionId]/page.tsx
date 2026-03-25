'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useChatStore } from '@/stores/chat-store-context';
import { WorkspacePanel } from '@/components/layout/workspace-panel';
import { InspectorPanel } from '@/components/layout/inspector-panel';
import type { UUIDv7 } from '@/types';

export default function ChatSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const switchChat = useChatStore((s) => s.switchChat);

  const sessions = useChatStore((s) => s.sessions);

  useEffect(() => {
    if (!sessionId || sessionId === activeSessionId) return;
    // Only switch if the session is still in the active sessions list
    const exists = sessions.some((s) => s.id === sessionId);
    if (exists) {
      void switchChat(sessionId as UUIDv7);
    }
  }, [sessionId, activeSessionId, switchChat, sessions]);

  return (
    <div className="grid h-full grid-cols-[1fr_320px]">
      <WorkspacePanel />
      <InspectorPanel />
    </div>
  );
}
