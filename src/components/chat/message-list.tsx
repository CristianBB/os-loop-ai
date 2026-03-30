'use client';

import { forwardRef, useImperativeHandle } from 'react';
import type { ConversationMessage } from '@/types';
import { cn } from '@/lib/ui/cn';
import { useAutoScroll } from '@/hooks/use-auto-scroll';
import { ScrollToBottomButton } from './scroll-to-bottom-button';
import { MessageBubble, StreamingBubble, TypingIndicator } from './message-bubble';

export interface MessageListProps {
  messages: ConversationMessage[];
  pendingText: string;
  isStreaming: boolean;
  className?: string;
}

export interface MessageListHandle {
  resetAutoScroll: () => void;
}

export const MessageList = forwardRef<MessageListHandle, MessageListProps>(
  function MessageList({ messages, pendingText, isStreaming, className }, ref) {
    const { containerRef, endRef, isAtBottom, scrollToBottom, resetAutoScroll, handleScroll } =
      useAutoScroll({ deps: [messages.length, pendingText] });

    useImperativeHandle(ref, () => ({ resetAutoScroll }), [resetAutoScroll]);

    return (
      <div className="relative min-h-0 flex-1">
        <div
          ref={containerRef}
          onScroll={handleScroll}
          role="log"
          aria-label="Message history"
          className={cn('h-full space-y-4 overflow-y-auto p-4', className)}
        >
          {messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}
          {isStreaming && !pendingText && <TypingIndicator />}
          {isStreaming && pendingText && <StreamingBubble text={pendingText} />}
          <div ref={endRef} />
        </div>
        <ScrollToBottomButton visible={!isAtBottom} onClick={scrollToBottom} />
      </div>
    );
  },
);
