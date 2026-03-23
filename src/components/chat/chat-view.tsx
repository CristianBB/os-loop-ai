'use client';

import { cn } from '@/lib/ui/cn';
import { useChatStore } from '@/stores/chat-store-context';
import { EmptyState } from '@/components/primitives/empty-state';
import { MessageList } from './message-list';
import { Composer } from './composer';

export function ChatView({ className }: { className?: string }) {
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const messages = useChatStore((s) => s.messages);
  const pendingAssistantText = useChatStore((s) => s.pendingAssistantText);
  const runStatus = useChatStore((s) => s.runStatus);
  const runError = useChatStore((s) => s.runError);

  if (!activeSessionId) {
    return (
      <EmptyState
        title="Start a conversation"
        description="Ask anything, create skills, or explore your agent's memory."
      />
    );
  }

  return (
    <div className={cn('flex min-h-0 h-full flex-col', className)}>
      <MessageList
        messages={messages}
        pendingText={pendingAssistantText}
        isStreaming={runStatus === 'running'}
      />
      {runStatus === 'failed' && runError && (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {runError}
        </div>
      )}
      <Composer />
    </div>
  );
}
