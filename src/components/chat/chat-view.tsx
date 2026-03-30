'use client';

import { useCallback, useRef } from 'react';
import { cn } from '@/lib/ui/cn';
import { useChatStore } from '@/stores/chat-store-context';
import { EmptyState } from '@/components/primitives/empty-state';
import { MessageList, type MessageListHandle } from './message-list';
import { Composer } from './composer';
import { RunRecoveryBanner } from './run-recovery-banner';
import { SuggestionChips, DEFAULT_DISCOVERY_CHIPS } from './suggestion-chips';

function getLanguage(): string {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.slice(0, 2);
  }
  return 'en';
}

export function ChatView({ className }: { className?: string }) {
  const activeSessionId = useChatStore((s) => s.activeSessionId);
  const messages = useChatStore((s) => s.messages);
  const pendingAssistantText = useChatStore((s) => s.pendingAssistantText);
  const runStatus = useChatStore((s) => s.runStatus);
  const runError = useChatStore((s) => s.runError);
  const createChat = useChatStore((s) => s.createChat);
  const sendMessage = useChatStore((s) => s.sendMessage);

  const messageListRef = useRef<MessageListHandle>(null);

  const lang = getLanguage();
  const chips = DEFAULT_DISCOVERY_CHIPS[lang] ?? DEFAULT_DISCOVERY_CHIPS.en;

  const handleEmptyStateChipClick = useCallback(
    async (message: string) => {
      await createChat();
      await sendMessage(message);
      messageListRef.current?.resetAutoScroll();
    },
    [createChat, sendMessage],
  );

  const handlePostWelcomeChipClick = useCallback(
    (message: string) => {
      sendMessage(message);
      messageListRef.current?.resetAutoScroll();
    },
    [sendMessage],
  );

  const handleSend = useCallback(() => {
    messageListRef.current?.resetAutoScroll();
  }, []);

  if (!activeSessionId) {
    return (
      <EmptyState
        title="Start a conversation"
        description="Ask anything, create skills, or explore your agent's memory."
        action={
          <SuggestionChips
            chips={chips}
            onChipClick={handleEmptyStateChipClick}
            className="justify-center"
          />
        }
      />
    );
  }

  const isPostWelcome =
    messages.length === 1 &&
    messages[0].role === 'assistant' &&
    runStatus !== 'running';

  return (
    <div className={cn('flex min-h-0 h-full flex-col', className)}>
      <MessageList
        ref={messageListRef}
        messages={messages}
        pendingText={pendingAssistantText}
        isStreaming={runStatus === 'running'}
      />
      {isPostWelcome && (
        <SuggestionChips
          chips={chips}
          onChipClick={handlePostWelcomeChipClick}
          className="justify-center px-4 pb-2"
        />
      )}
      <RunRecoveryBanner />
      {runStatus === 'failed' && runError && (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {runError}
        </div>
      )}
      <Composer onSend={handleSend} />
    </div>
  );
}
